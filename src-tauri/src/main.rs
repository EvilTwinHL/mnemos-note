// У релізній збірці не показуємо вікно консолі
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    mynote_lib::run()
}
