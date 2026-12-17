#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::Engine;
use tauri::Manager;
use std::path::PathBuf;
use std::hash::{Hash, Hasher};

fn links(window: &tauri::WebviewWindow) -> Result<PathBuf,String> {
    window.path().app_local_data_dir().map(|p| p.join("project-links")).map_err(|e|e.to_string())
}

fn link_data(path: &Path, bytes: &[u8]) -> String {
    let mut hash=std::collections::hash_map::DefaultHasher::new();
    bytes.hash(&mut hash);
    format!("{}\n{}",hash.finish(),path.display())
}

fn register(dir: &Path, path: &Path, bytes: &[u8]) -> std::io::Result<String> {
    std::fs::create_dir_all(dir)?;
    let mut link=tempfile::Builder::new().prefix("project").rand_bytes(24).tempfile_in(dir)?;
    link.write_all(link_data(path,bytes).as_bytes())?;
    let (_,file)=link.keep()?;
    Ok(file.file_name().unwrap().to_string_lossy().into_owned())
}

fn save_linked(dir:&Path,id:&str,bytes:&[u8])->Result<(),String>{
    if id.len()!=31 || !id.starts_with("project") || !id.bytes().all(|c|c.is_ascii_alphanumeric()){
        return Err("Неизвестный идентификатор проекта".into())
    }
    let link=dir.join(id);
    let entry=std::fs::read_to_string(&link).map_err(|e|e.to_string())?;
    let path=Path::new(entry.split_once('\n').ok_or("Нет связи с файлом")?.1);
    if !path.extension().is_some_and(|s|s.eq_ignore_ascii_case("json")) ||
        entry!=link_data(path,read_json(path)?.as_bytes()){
        return Err("Файл изменился на диске. Откройте его заново или сохраните копию через «Сохранить как…»".into())
    }
    write_file(path,bytes).map_err(|e|e.to_string())?;
    write_file(&link,link_data(path,bytes).as_bytes()).map_err(|e|e.to_string())
}

use std::fs::File;
use std::io::{Read, Write};
use std::path::Path;

const MAX_JSON: usize = 5_000_000;

fn read_json(path: &Path) -> Result<String, String> {
    let mut bytes = Vec::new();
    File::open(path)
        .and_then(|file| file.take(MAX_JSON as u64 + 1).read_to_end(&mut bytes))
        .map_err(|e| e.to_string())?;
    if bytes.len() > MAX_JSON {
        return Err("Файл больше 5 МБ".into());
    }
    String::from_utf8(bytes).map_err(|_| "Ожидается текст UTF-8".into())
}

#[tauri::command]
async fn open_project(window: tauri::WebviewWindow) -> Result<Option<(String, Option<String>)>, String> {
    let path = rfd::FileDialog::new()
        .set_parent(&window)
        .set_title("Открыть проект или библиотеку")
        .add_filter("Файлы SchemArt", &["json"])
        .pick_file();
    path.map(|p| {
        let data = read_json(&p)?;
        let id = p.extension().is_some_and(|s| s.eq_ignore_ascii_case("json")).then(|| register(&links(&window)?, &p, data.as_bytes()).map_err(|e|e.to_string())).transpose()?;
        Ok((data, id))
    }).transpose()
}

fn write_file(path: &Path, data: &[u8]) -> std::io::Result<()> {
    let folder = path.parent().ok_or(std::io::ErrorKind::InvalidInput)?;
    let mut file = tempfile::NamedTempFile::new_in(folder)?;
    file.write_all(data)?;
    file.as_file().sync_all()?;
    file.persist(path)?;
    Ok(())
}

#[tauri::command]
async fn save_file(
    window: tauri::WebviewWindow,
    title: String,
    ext: String,
    data: String,
    handle: Option<String>,
) -> Result<Option<String>, String> {
    let (label, suffix) = match ext.as_str() {
        "schemart.json" => ("Проект SchemArt", "json"),
        "library.json" => ("Библиотека SchemArt", "json"),
        "pdf" => ("Документ PDF", "pdf"),
        "png" => ("Изображение PNG", "png"),
        "dxf" => ("AutoCAD DXF", "dxf"),
        "svg" => ("Векторный рисунок", "svg"),
        _ => return Err("Неизвестный формат".into()),
    };
    if suffix == "json" && data.len() > MAX_JSON {
        return Err("Файл больше 5 МБ".into());
    }
    if let Some(id) = handle {
        if ext != "schemart.json" { return Err("Неверный формат проекта".into()); }
        save_linked(&links(&window)?, &id, data.as_bytes())?;
        return Ok(Some(id));
    }
    let safe = title.replace(|c: char| c.is_control() || r#"<>:"/|?*"#.contains(c), "_");
    if let Some(path) = rfd::FileDialog::new()
        .set_parent(&window)
        .set_title("Сохранить как")
        .add_filter(label, &[suffix])
        .set_file_name(format!("{safe}.{ext}"))
        .save_file()
    {
        if !path.extension().is_some_and(|s| s.eq_ignore_ascii_case(suffix)) {
            return Err(format!("Выберите файл с расширением .{suffix}"));
        }
        let bytes = match suffix {
            "pdf" | "png" => base64::engine::general_purpose::STANDARD.decode(data).map_err(|e| e.to_string())?,
            _ => data.into_bytes(),
        };
        write_file(&path, &bytes).map_err(|e| e.to_string())?;
        return (ext == "schemart.json").then(|| register(&links(&window)?, &path, &bytes).map_err(|e|e.to_string())).transpose();
    }
    Ok(None)
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![open_project, save_file])
        .run(tauri::generate_context!())
        .expect("Не удалось запустить SchemArt");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn persistent_link_and_external_change(){
        let dir=tempfile::tempdir().unwrap();
        let p=dir.path().join("Проект.json");
        write_file(&p,b"one").unwrap();
        let id=register(dir.path(),&p,b"one").unwrap();
        save_linked(dir.path(),&id,b"two").unwrap();
        save_linked(dir.path(),&id,b"three").unwrap();
        write_file(&p,b"outside").unwrap();
        assert!(save_linked(dir.path(),&id,b"four").is_err());
        assert_eq!(read_json(&p).unwrap(),"outside");
    }

    #[test]
    fn replace_and_read_project() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Шкаф 1.schemart.json");
        write_file(&path, b"old content").unwrap();
        write_file(&path, "{}".as_bytes()).unwrap();
        assert_eq!(read_json(&path).unwrap(), "{}");
        assert_eq!(dir.path().read_dir().unwrap().count(), 1);
        write_file(&path, &vec![0; MAX_JSON + 1]).unwrap();
        assert!(read_json(&path).is_err());
    }
}
