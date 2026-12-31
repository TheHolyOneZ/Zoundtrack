use tauri::State as Shared;
use zt_finder::{
    Finder, Opened, Song, Trouble,
    matcher::{Match, Place},
    people::{Loved, Person, Theirs},
};

type Answer<T> = Result<T, Trouble>;

#[cfg(debug_assertions)]
mod fake {
    use std::sync::atomic::{AtomicU32, Ordering};

    use zt_finder::{
        Opened, Song,
        matcher::{Match, Place},
        people::{Loved, Person, Theirs},
    };

    pub fn on() -> bool {
        std::env::var_os("ZT_WEB_FAKE").is_some()
    }
    pub fn song(id: &str, title: &str) -> Song {
        Song {
            id: id.into(),
            title: title.into(),
            artists: vec!["Test Band".into()],
            seconds: 200.0,
            ..Song::default()
        }
    }
    pub fn songs(text: &str) -> Vec<Song> {
        (1..=3).map(|i| song(&format!("yt:okay-{i}"), &format!("{text} {i}"))).collect()
    }
    pub fn matches(wanted: &Song) -> Vec<Match> {
        static ROUND: AtomicU32 = AtomicU32::new(0);
        let ids = match ROUND.fetch_add(1, Ordering::Relaxed) {
            0 => vec!["yt:blocked-1".to_owned(), "yt:allowed-1".to_owned()],
            1 => vec!["yt:short-2".to_owned()],
            n => vec![format!("yt:okay-{n}")],
        };
        ids.iter().map(|id| Match { score: 0.9, song: song(id, &wanted.title) }).collect()
    }
    pub fn people(place: Place) -> Vec<Person> {
        let one = |id: &str, name: &str| Person {
            place,
            id: id.into(),
            name: name.into(),
            handle: name.to_lowercase(),
            cover: None,
            likes: (place == Place::Soundcloud).then_some(3),
            lists: Some(2),
        };
        vec![one("7", "Mira"), one("8", "Mirage")]
    }
    static LOOKS: AtomicU32 = AtomicU32::new(0);
    pub fn lists(place: Place) -> Vec<Theirs> {
        let look = LOOKS.fetch_add(1, Ordering::Relaxed);
        let one = |name: &str, count, saved| Theirs {
            link: format!("https://{place:?}.test/{name}"),
            title: name.into(),
            cover: None,
            count,
            mark: format!("{name} {}", look > 1),
            saved,
        };
        let mut all = vec![one("Night", 3, false), one("Kitchen", 2, false), one("Saved", 1, true)];
        if look > 1 {
            all.insert(0, one("Brandnew", 1, false));
        }
        all
    }
    pub fn loved() -> Vec<Loved> {
        let second = LOOKS.load(Ordering::Relaxed) > 2;
        let ids: &[u32] = if second { &[4, 2, 1] } else { &[3, 2, 1] };
        let one = |n: &u32| Loved {
            at: format!("2099-0{n}-01T10:00:00Z"),
            song: song(&format!("sc:9{n}"), &format!("Loved {n}")),
        };
        ids.iter().map(one).collect()
    }
    pub fn list(link: &str) -> Option<Opened> {
        let name = link.split_once(".test/")?.1.to_owned();
        let second = LOOKS.load(Ordering::Relaxed) > 2;
        let ids: &[u32] = match (name.as_str(), second) {
            ("Night", false) => &[1, 2, 3],
            ("Night", true) => &[1, 4, 3],
            ("Kitchen", _) => &[5, 6],
            _ => &[7],
        };
        let songs = ids.iter().map(|n| song(&format!("sc:{n}"), &format!("Track {n}"))).collect();
        Some(Opened { kind: "list", from: "SoundCloud", title: name, songs, ..Opened::default() })
    }
    pub fn opened() -> Opened {
        let songs = (1..=4).map(|i| song(&format!("idea:am:{i}"), &format!("Idea {i}"))).collect();
        let title = "From a link".into();
        Opened { kind: "list", from: "Apple Music", title, songs, ..Opened::default() }
    }
}

#[tauri::command]
pub async fn find_songs(finder: Shared<'_, Finder>, place: Place, text: String) -> Answer<Vec<Song>> {
    #[cfg(debug_assertions)]
    if fake::on() {
        return Ok(fake::songs(&text));
    }
    finder.search(place, &text).await
}

#[tauri::command]
pub async fn find_match(
    finder: Shared<'_, Finder>,
    song: Song,
    order: Vec<Place>,
) -> Answer<Vec<Match>> {
    #[cfg(debug_assertions)]
    if fake::on() {
        return Ok(fake::matches(&song));
    }
    finder.find(&song, &order).await
}

#[tauri::command]
pub async fn find_link(finder: Shared<'_, Finder>, link: String) -> Answer<Opened> {
    #[cfg(debug_assertions)]
    if fake::on() {
        return Ok(fake::list(&link).unwrap_or_else(fake::opened));
    }
    finder.open(&link).await
}

#[tauri::command]
pub async fn find_dress(finder: Shared<'_, Finder>, song: Song) -> Answer<Option<Song>> {
    #[cfg(debug_assertions)]
    if fake::on() {
        return Ok(None);
    }
    finder.dress(&song).await
}

#[tauri::command]
pub async fn find_radio(finder: Shared<'_, Finder>, id: String) -> Answer<Vec<Song>> {
    finder.radio(&id).await
}

#[tauri::command]
pub async fn people_find(finder: Shared<'_, Finder>, place: Place, text: String) -> Answer<Vec<Person>> {
    #[cfg(debug_assertions)]
    if fake::on() {
        return Ok(fake::people(place));
    }
    finder.people(place, &text).await
}

#[tauri::command]
pub async fn people_lists(finder: Shared<'_, Finder>, place: Place, id: String) -> Answer<Vec<Theirs>> {
    #[cfg(debug_assertions)]
    if fake::on() {
        return Ok(fake::lists(place));
    }
    finder.lists_of(place, &id).await
}

#[tauri::command]
pub async fn people_loved(finder: Shared<'_, Finder>, place: Place, id: String) -> Answer<Vec<Loved>> {
    #[cfg(debug_assertions)]
    if fake::on() {
        return Ok(if place == Place::Soundcloud { fake::loved() } else { vec![] });
    }
    finder.loved_by(place, &id).await
}

#[tauri::command]
pub async fn find_videos(finder: Shared<'_, Finder>, ids: Vec<String>) -> Answer<Vec<Song>> {
    #[cfg(debug_assertions)]
    if fake::on() {
        return Ok(ids.iter().map(|id| fake::song(&format!("yt:{id}"), &format!("Video {id}"))).collect());
    }
    finder.videos(&ids).await
}
