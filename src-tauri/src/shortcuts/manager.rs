use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use crate::asr::{AsrEngine, SessionOrigin};
use crate::audio::AudioCapture;
use crate::commands::voice_activation_commands::is_voice_activation_paused_for_recording;
use crate::overlay::manager::OverlayManager;
use crate::shortcuts::state_machine::{PttMode, PttState, PttStateMachine};
use crate::system::foreground_window::capture_foreground_window;
use crate::system::gemini::{ExecutionMode, GeminiState};
use crate::wake_word::WakeWordService;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickDictationSettings {
    pub enabled: bool,
    pub shortcut: String, // e.g. "Ctrl+Shift+Space"
    pub mode: PttMode,    // PushToTalk | Toggle
    pub auto_paste: bool,
    pub timeout_seconds: u32,
    pub show_waveform: bool,
}

impl Default for QuickDictationSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            shortcut: "Ctrl+Shift+B".to_string(),
            mode: PttMode::PushToTalk,
            auto_paste: true,
            timeout_seconds: 15,
            show_waveform: true,
        }
    }
}

pub struct ShortcutManager {
    settings: Arc<RwLock<QuickDictationSettings>>,
    state_machine: Arc<RwLock<PttStateMachine>>,
    registered_shortcut: Arc<RwLock<Option<String>>>,
    last_session_id: Arc<RwLock<Option<String>>>,
}

impl ShortcutManager {
    pub fn new() -> Self {
        let settings = QuickDictationSettings::default();
        let mode = settings.mode;
        Self {
            settings: Arc::new(RwLock::new(settings)),
            state_machine: Arc::new(RwLock::new(PttStateMachine::new(mode))),
            registered_shortcut: Arc::new(RwLock::new(None)),
            last_session_id: Arc::new(RwLock::new(None)),
        }
    }

    pub fn settings(&self) -> QuickDictationSettings {
        self.settings.read().clone()
    }

    pub fn state(&self) -> PttState {
        self.state_machine.read().state()
    }

    pub fn trigger_start(&self, app: &AppHandle) {
        let current_state = self.state_machine.read().state();
        if current_state == PttState::Recording || current_state == PttState::Finalizing {
            self.stop_quick_dictation(app);
            return;
        }

        if current_state == PttState::Starting {
            log::warn!("Ignoring start request: dictation is already starting.");
            return;
        }

        let asr_engine = app.state::<Arc<AsrEngine>>();
        if asr_engine.is_recording() {
            log::warn!("Ignoring start request: another recording session is already active.");
            return;
        }

        // A previous result or error overlay may still be open. Dismiss it so the fresh
        // session starts from a clean Idle state instead of being blocked by stale UI.
        if matches!(
            current_state,
            PttState::Result | PttState::Cancelled | PttState::Error
        ) || OverlayManager::is_visible(app)
        {
            self.dismiss_overlay(app);
        }

        if self.state_machine.write().on_press() {
            self.start_quick_dictation(app, false);
        }
    }

    pub fn can_start_from_wake_word(ptt_state: PttState, asr_is_recording: bool) -> bool {
        PttStateMachine::can_start_from_wake_word(ptt_state, asr_is_recording)
    }

    /// Wake-word entry point: starts Quick Dictation only when idle, and NEVER toggle-stops
    /// an active or finalizing session or dismisses an open result overlay.
    pub fn trigger_start_from_wake_word(&self, app: &AppHandle) {
        let asr_engine = app.state::<Arc<AsrEngine>>();
        let current_state = self.state_machine.read().state();

        if !Self::can_start_from_wake_word(current_state, asr_engine.is_recording()) {
            log::info!(
                "Ignoring wake word trigger while state={:?}, asr_recording={}",
                current_state,
                asr_engine.is_recording()
            );
            return;
        }

        if let Some(wake_word) = app.try_state::<Arc<WakeWordService>>() {
            wake_word.pause();
        }

        self.state_machine.write().on_press();
        self.start_quick_dictation(app, true);
    }

    pub fn trigger_stop(&self, app: &AppHandle) {
        self.stop_quick_dictation(app);
    }

    pub fn update_settings(
        &self,
        app: &AppHandle,
        new_settings: QuickDictationSettings,
    ) -> Result<(), String> {
        {
            let mut s = self.settings.write();
            *s = new_settings.clone();
            self.state_machine.write().set_mode(new_settings.mode);
        }

        // Always register the shortcut with the OS
        self.register_shortcut(app, &new_settings.shortcut, new_settings.enabled)?;

        Ok(())
    }

    pub fn register_shortcut(
        &self,
        app: &AppHandle,
        shortcut_str: &str,
        enabled: bool,
    ) -> Result<(), String> {
        // Unregister previous
        if let Some(prev) = self.registered_shortcut.write().take() {
            if let Ok(sc) = prev.parse::<Shortcut>() {
                let _ = app.global_shortcut().unregister(sc);
            }
        }

        if !enabled || shortcut_str.trim().is_empty() {
            log::info!("Global shortcut disabled by settings.");
            return Ok(());
        }

        let shortcut = shortcut_str
            .parse::<Shortcut>()
            .map_err(|e| format!("Invalid shortcut format '{shortcut_str}': {e}"))?;

        app.global_shortcut()
            .register(shortcut)
            .map_err(|e| format!("Failed to register global shortcut '{shortcut_str}': {e}"))?;

        *self.registered_shortcut.write() = Some(shortcut_str.to_string());
        log::info!(
            "Successfully registered global shortcut: '{}'",
            shortcut_str
        );
        Ok(())
    }

    pub fn handle_shortcut_event(&self, app: &AppHandle, state: ShortcutState) {
        if !self.settings.read().enabled {
            return;
        }

        match state {
            ShortcutState::Pressed => {
                log::info!("Global shortcut PRESSED");
                let (current_state, mode) = {
                    let sm = self.state_machine.read();
                    (sm.state(), sm.mode())
                };

                match mode {
                    PttMode::PushToTalk => {
                        // While the key is held, the OS may emit auto-repeat presses: ignore
                        // them if a session is already starting, recording, or finalizing.
                        if matches!(
                            current_state,
                            PttState::Starting | PttState::Recording | PttState::Finalizing
                        ) {
                            return;
                        }

                        // Leftover result overlay from a previous dictation: dismiss it and start fresh.
                        if current_state == PttState::Result || OverlayManager::is_visible(app) {
                            self.dismiss_overlay(app);
                        }

                        let asr_engine = app.state::<Arc<AsrEngine>>();
                        if asr_engine.is_recording() {
                            log::warn!(
                                "Ignoring global shortcut press: another recording session is already active."
                            );
                            return;
                        }

                        if self.state_machine.write().on_press() {
                            self.start_quick_dictation(app, false);
                        }
                    }
                    PttMode::Toggle => {
                        if current_state == PttState::Recording
                            || current_state == PttState::Finalizing
                        {
                            // In Toggle workflow, pressing the shortcut while recording stops the session.
                            self.stop_quick_dictation(app);
                        } else if current_state == PttState::Starting {
                            // Pressed again while startup is still in progress: latch a stop request.
                            let _ = self.state_machine.write().on_press();
                        } else {
                            if current_state == PttState::Result || OverlayManager::is_visible(app) {
                                self.dismiss_overlay(app);
                            }

                            let asr_engine = app.state::<Arc<AsrEngine>>();
                            if asr_engine.is_recording() {
                                log::warn!(
                                    "Ignoring global shortcut press: another recording session is already active."
                                );
                                return;
                            }

                            if self.state_machine.write().on_press() {
                                self.start_quick_dictation(app, false);
                            }
                        }
                    }
                }
            }
            ShortcutState::Released => {
                log::info!("Global shortcut RELEASED");
                // Push-to-Talk stops recording on release. In Toggle mode on_release() is a no-op.
                let should_stop = self.state_machine.write().on_release();
                if should_stop {
                    self.stop_quick_dictation(app);
                }
            }
        }
    }

    fn start_quick_dictation(&self, app: &AppHandle, from_wake_word: bool) {
        let asr_engine = app.state::<Arc<AsrEngine>>();
        let audio_capture = app.state::<Arc<AudioCapture>>();

        // 1. Check if studio or another session is recording
        if asr_engine.is_recording() {
            log::warn!(
                "Cannot start Quick Dictation: another recording session is already active."
            );
            let _ = app.emit(
                "quick-dictation://error",
                "RECORDING_ALREADY_ACTIVE: Recording is already in progress.",
            );
            self.state_machine.write().on_error();
            return;
        }

        // Release standby wake-word capture strictly before loading/starting active mic capture.
        if let Some(wake_word) = app.try_state::<Arc<WakeWordService>>() {
            wake_word.pause();
        }

        // 2. Capture active foreground window BEFORE overlay opens
        let is_online = app
            .try_state::<Arc<GeminiState>>()
            .map(|g| g.execution_mode() == ExecutionMode::Online)
            .unwrap_or(false);

        let session_result = if is_online {
            let snapshot = app.state::<Arc<GeminiState>>().settings_snapshot();
            if snapshot.api_key.trim().is_empty() {
                let _ = app.emit(
                    "quick-dictation://error",
                    "GEMINI_KEY_REQUIRED: Add and save a Gemini API key in AI Connection settings."
                        .to_string(),
                );
                self.state_machine.write().on_error();
                self.resume_wake_word_if_idle(app);
                return;
            }
            capture_foreground_window();
            asr_engine.start_online_recording(
                app.clone(),
                SessionOrigin::QuickDictation,
                snapshot.api_key,
                snapshot.model,
                None,
            )
        } else {
            let models = match asr_engine.ensure_models_loaded() {
                Ok(m) => m,
                Err(e) => {
                    log::error!("Cannot start Quick Dictation: models not loaded: {e}");
                    let _ = app.emit("quick-dictation://error", format!("MODEL_ERROR: {e}"));
                    self.state_machine.write().on_error();
                    self.resume_wake_word_if_idle(app);
                    return;
                }
            };
            capture_foreground_window();
            asr_engine.start_recording(app.clone(), models, SessionOrigin::QuickDictation, None)
        };

        // 3. Start recognition session with QuickDictation origin
        let session_id = match session_result {
            Ok(sid) => sid,
            Err(e) => {
                log::error!("Failed to start ASR session: {e}");
                let _ = app.emit("quick-dictation://error", e);
                self.state_machine.write().on_error();
                self.resume_wake_word_if_idle(app);
                return;
            }
        };

        *self.last_session_id.write() = Some(session_id.clone());

        // 5. Start microphone capture
        if let Err(e) = audio_capture.start_capture(app.clone(), Arc::clone(&asr_engine)) {
            log::error!("Failed to start microphone: {e}");
            let _ = asr_engine.cancel_recording(SessionOrigin::QuickDictation);
            let _ = app.emit("quick-dictation://error", format!("MIC_ERROR: {e}"));
            self.state_machine.write().on_error();
            self.resume_wake_word_if_idle(app);
            return;
        }

        // 6. Modal overlay centered at bottom of active desktop monitor and shown on main thread
        let app_ui = app.clone();
        let _ = app.run_on_main_thread(move || {
            OverlayManager::position_beside_icon(&app_ui);
            let _ = OverlayManager::show(&app_ui, true);
        });

        // 7. Notify state machine and UI
        let should_stop_immediately = self.state_machine.write().on_started();
        if from_wake_word && asr_engine.vocal_mode_config().sound_feedback {
            let _ = app.emit("quick-dictation://wake-chime", ());
        }
        let _ = app.emit("quick-dictation://started", session_id);

        // The Push-to-Talk key was released while the session was still starting:
        // stop now so a quick tap still finalizes and pastes cleanly.
        if should_stop_immediately {
            self.stop_quick_dictation(app);
        }
    }

    pub fn cancel_dictation_session(&self, app: &AppHandle) {
        log::info!("Cancelling Quick Dictation session...");
        let asr_engine = app.state::<Arc<AsrEngine>>();
        let audio_capture = app.state::<Arc<AudioCapture>>();

        audio_capture.stop_capture();
        let _ = asr_engine.cancel_recording(SessionOrigin::QuickDictation);
        self.state_machine.write().reset_to_idle();
        let _ = OverlayManager::hide(app);
        let _ = app.emit("quick-dictation://dismissed", ());
        self.resume_wake_word_if_idle(app);
    }

    fn stop_quick_dictation(&self, app: &AppHandle) {
        log::info!("Stopping Quick Dictation session...");
        let asr_engine = app.state::<Arc<AsrEngine>>();
        let audio_capture = app.state::<Arc<AudioCapture>>();
        let is_online = asr_engine.is_active_session_online();

        // Stop capture, flush resampler, finalize ASR session
        audio_capture.stop_capture();
        let _ = asr_engine.stop_recording(SessionOrigin::QuickDictation);

        self.state_machine.write().on_finalized();

        // Keep overlay shown and focused so the user can inspect, edit, and copy the text.
        // Voice Activation intentionally remains paused while PttState::Result is active.
        OverlayManager::position_beside_icon(app);
        let _ = OverlayManager::show(app, false);
        if !is_online {
            let _ = app.emit("quick-dictation://finalized", ());
        }
    }

    pub fn dismiss_overlay(&self, app: &AppHandle) {
        self.state_machine.write().reset_to_idle();
        let _ = OverlayManager::hide(app);
        let _ = app.emit("quick-dictation://dismissed", ());
        self.resume_wake_word_if_idle(app);
    }

    fn resume_wake_word_if_idle(&self, app: &AppHandle) {
        let asr_engine = app.state::<Arc<AsrEngine>>();
        if let Some(wake_word) = app.try_state::<Arc<WakeWordService>>() {
            if !is_voice_activation_paused_for_recording(&asr_engine, self) {
                wake_word.resume_if_enabled();
            }
        }
    }
}
