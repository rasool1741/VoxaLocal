use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize};

pub struct OverlayManager;

const ICON_WINDOW_SIZE: f64 = 80.0;
const PANEL_WIDTH: f64 = 380.0;
const PANEL_HEIGHT: f64 = 240.0;

impl OverlayManager {
    /// Positions the always-on-top desktop icon in the bottom-right corner of the primary monitor.
    fn position_icon_default(app: &AppHandle, window: &tauri::WebviewWindow) {
        if let Some(monitor) = window
            .primary_monitor()
            .ok()
            .flatten()
            .or_else(|| app.primary_monitor().ok().flatten())
        {
            let scale = monitor.scale_factor();
            let size = (ICON_WINDOW_SIZE * scale).round() as i32;
            let margin_right = (22.0 * scale).round() as i32;
            let margin_bottom = (64.0 * scale).round() as i32;
            let screen_pos = monitor.position();
            let screen_size = monitor.size();

            let x = screen_pos.x + screen_size.width as i32 - size - margin_right;
            let y = screen_pos.y + screen_size.height as i32 - size - margin_bottom;

            let _ = window.set_size(tauri::Size::Physical(PhysicalSize {
                width: size as u32,
                height: size as u32,
            }));
            let _ = window.set_position(tauri::Position::Physical(PhysicalPosition { x, y }));
        }
    }

    /// Shows the persistent circular dictation icon at the bottom-right of the desktop.
    pub fn init_icon(app: &AppHandle) -> Result<(), String> {
        let window = app
            .get_webview_window("dictation-icon")
            .ok_or_else(|| "Dictation icon window not found".to_string())?;

        let _ = window.set_always_on_top(true);
        Self::position_icon_default(app, &window);
        window
            .show()
            .map_err(|e| format!("Failed to show dictation icon: {e}"))?;
        let _ = window.unminimize();
        log::info!("Dictation desktop icon shown.");
        Ok(())
    }

    /// Shows the floating quick dictation overlay window.
    /// If `no_activate` is true (e.g. during Push-to-Talk recording), the window is displayed
    /// without stealing input focus from the active foreground application.
    pub fn show(app: &AppHandle, no_activate: bool) -> Result<(), String> {
        let window = app
            .get_webview_window("quick-dictation")
            .ok_or_else(|| "Quick dictation window not found".to_string())?;

        // Ensure window is always on top and visible
        let _ = window.set_always_on_top(true);
        window
            .show()
            .map_err(|e| format!("Failed to show overlay: {e}"))?;
        let _ = window.unminimize();

        // During active Push-to-Talk recording we must not steal keyboard focus from the
        // application the user is dictating into. Only focus the overlay when it is meant
        // to be interactive (e.g. showing the final transcript for review).
        if !no_activate {
            let _ = window.set_focus();
            log::info!("Overlay window shown and focused.");
        } else {
            log::info!("Overlay window shown without activating.");
        }
        Ok(())
    }

    /// Hides the floating quick dictation panel. The persistent desktop icon stays visible.
    pub fn hide(app: &AppHandle) -> Result<(), String> {
        let window = app
            .get_webview_window("quick-dictation")
            .ok_or_else(|| "Quick dictation window not found".to_string())?;

        window
            .hide()
            .map_err(|e| format!("Failed to hide overlay: {e}"))?;
        log::info!("Overlay panel hidden.");
        Ok(())
    }

    /// Returns true if the quick dictation panel is currently visible.
    pub fn is_visible(app: &AppHandle) -> bool {
        app.get_webview_window("quick-dictation")
            .and_then(|w| w.is_visible().ok())
            .unwrap_or(false)
    }

    /// Places the compact dictation panel next to the desktop icon.
    /// It opens on the left of the icon when there is room, otherwise on the right or above it.
    pub fn position_beside_icon(app: &AppHandle) {
        let Some(window) = app.get_webview_window("quick-dictation") else {
            return;
        };

        let icon = app.get_webview_window("dictation-icon");
        let monitor = icon
            .as_ref()
            .and_then(|w| w.current_monitor().ok().flatten())
            .or_else(|| window.current_monitor().ok().flatten())
            .or_else(|| window.primary_monitor().ok().flatten())
            .or_else(|| app.primary_monitor().ok().flatten());

        let Some(monitor) = monitor else {
            return;
        };

        let scale = monitor.scale_factor();
        let panel_width = (PANEL_WIDTH * scale).round() as i32;
        let panel_height = (PANEL_HEIGHT * scale).round() as i32;
        let _ = window.set_size(tauri::Size::Physical(PhysicalSize {
            width: panel_width as u32,
            height: panel_height as u32,
        }));

        let screen_pos = monitor.position();
        let screen_size = monitor.size();
        let left = screen_pos.x;
        let top = screen_pos.y;
        let right = screen_pos.x + screen_size.width as i32;
        let bottom = screen_pos.y + screen_size.height as i32;
        let edge_margin = (8.0 * scale).round() as i32;
        let gap = (10.0 * scale).round() as i32;

        let icon_geometry = icon.as_ref().and_then(|w| {
            let pos = w.outer_position().ok()?;
            let size = w.outer_size().ok()?;
            Some((pos.x, pos.y, size.width as i32, size.height as i32))
        });

        let Some((icon_x, icon_y, icon_w, icon_h)) = icon_geometry else {
            // Fallback: bottom-right corner of the monitor, inset above the taskbar area.
            let taskbar = (58.0 * scale).round() as i32;
            let x = right - panel_width - (24.0 * scale).round() as i32;
            let y = bottom - panel_height - taskbar;
            let _ = window.set_position(tauri::Position::Physical(PhysicalPosition { x, y }));
            return;
        };

        // Preferred: immediately to the left of the icon, bottom-aligned with it.
        let mut x = icon_x - panel_width - gap;
        let mut y = icon_y + icon_h - panel_height;

        let min_x = left + edge_margin;
        let max_x = right - panel_width - edge_margin;
        let min_y = top + edge_margin;
        let max_y = bottom - panel_height - edge_margin;

        if x < min_x {
            // Not enough room on the left: try the right side of the icon.
            let right_x = icon_x + icon_w + gap;
            if right_x <= max_x {
                x = right_x;
            } else {
                // Last resort: above the icon, horizontally centered on it.
                x = icon_x + icon_w / 2 - panel_width / 2;
                y = icon_y - panel_height - gap;
            }
        }

        x = x.clamp(min_x.min(max_x), max_x.max(min_x));
        y = y.clamp(min_y.min(max_y), max_y.max(min_y));

        let _ = window.set_position(tauri::Position::Physical(PhysicalPosition { x, y }));
    }
}
