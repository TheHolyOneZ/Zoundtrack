use std::{
    collections::HashSet,
    time::{SystemTime, UNIX_EPOCH},
};

use anyhow::{Result, ensure};
use http::Method;
use librespot_core::Session;
use librespot_protocol::playlist4_external::{
    Add, ChangeInfo, CreateListReply, Delta, Item, ItemAttributes, ListAttributes,
    ListAttributesPartialState, ListChanges, Mov, Op, OpList, Rem, SourceInfo, UpdateListAttributes, op,
    source_info::Client,
};
use protobuf::{Message, MessageField};
use serde::Deserialize;

const PART: usize = 100;

#[derive(Clone, Debug, Deserialize)]
pub struct Entry {
    pub id: String,
    pub at: Option<i64>,
}

fn now() -> i64 {
    let since = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default();
    i64::try_from(since.as_millis()).unwrap_or(0)
}

fn new_item(uri: &str) -> Item {
    let mut attributes = ItemAttributes::new();
    attributes.set_timestamp(now());
    let mut item = Item::new();
    item.set_uri(uri.into());
    item.attributes = MessageField::some(attributes);
    item
}

fn add_op(uris: &[String], first: bool) -> Op {
    let mut add = Add::new();
    add.items = uris.iter().map(|uri| new_item(uri)).collect();
    if first {
        add.set_add_first(true);
    } else {
        add.set_add_last(true);
    }
    let mut op = Op::new();
    op.set_kind(op::Kind::ADD);
    op.add = MessageField::some(add);
    op
}

fn remove_op(items: Vec<Item>) -> Op {
    let mut rem = Rem::new();
    rem.items = items;
    rem.set_items_as_key(true);
    let mut op = Op::new();
    op.set_kind(op::Kind::REM);
    op.rem = MessageField::some(rem);
    op
}

fn move_op(items: Vec<Item>, before: Option<Item>) -> Op {
    let mut mov = Mov::new();
    mov.items = items;
    match before {
        Some(item) => mov.add_before_item = MessageField::some(item),
        None => mov.set_add_last(true),
    }
    let mut op = Op::new();
    op.set_kind(op::Kind::MOV);
    op.mov = MessageField::some(mov);
    op
}

fn name_op(name: &str) -> Op {
    let mut values = ListAttributes::new();
    values.set_name(name.into());
    let mut state = ListAttributesPartialState::new();
    state.values = MessageField::some(values);
    let mut update = UpdateListAttributes::new();
    update.new_attributes = MessageField::some(state);
    let mut op = Op::new();
    op.set_kind(op::Kind::UPDATE_LIST_ATTRIBUTES);
    op.update_list_attributes = MessageField::some(update);
    op
}

async fn change(session: &Session, path: &str, ops: Vec<Op>) -> Result<()> {
    let mut source = SourceInfo::new();
    source.set_client(Client::CLIENT);
    let mut info = ChangeInfo::new();
    info.source = MessageField::some(source);
    let mut delta = Delta::new();
    delta.ops = ops;
    delta.info = MessageField::some(info);
    let mut changes = ListChanges::new();
    changes.deltas.push(delta);
    session
        .spclient()
        .request_with_protobuf(&Method::POST, &format!("{path}/changes"), None, &changes)
        .await?;
    Ok(())
}

fn list_path(id: &str) -> Result<String> {
    let bare = id.strip_prefix("spotify:playlist:").unwrap_or_default();
    ensure!(
        !bare.is_empty() && bare.bytes().all(|b| b.is_ascii_alphanumeric()),
        "this is not a playlist"
    );
    Ok(format!("/playlist/v2/playlist/{bare}"))
}

fn root_path(session: &Session) -> String {
    format!("/playlist/v2/user/{}/rootlist", session.username())
}

pub async fn create(session: &Session, name: &str, songs: &[String]) -> Result<String> {
    let mut start = OpList::new();
    start.ops.push(name_op(name));
    let answer = session
        .spclient()
        .request_with_protobuf(&Method::POST, "/playlist/v2/playlist", None, &start)
        .await?;
    let id = CreateListReply::parse_from_bytes(&answer)?.uri().to_owned();
    list_path(&id)?;
    change(session, &root_path(session), vec![add_op(std::slice::from_ref(&id), true)]).await?;
    add(session, &id, songs).await?;
    Ok(id)
}

pub async fn add(session: &Session, id: &str, songs: &[String]) -> Result<()> {
    let path = list_path(id)?;
    for part in songs.chunks(PART) {
        change(session, &path, vec![add_op(part, false)]).await?;
    }
    Ok(())
}

pub fn missing(there: &[Item], songs: &[String]) -> Vec<String> {
    let mut seen: HashSet<&str> = there.iter().map(Item::uri).collect();
    songs.iter().filter(|s| seen.insert(s)).cloned().collect()
}

pub fn find(there: &[Item], wanted: &[Entry]) -> Vec<Item> {
    let mut left: Vec<&Item> = there.iter().collect();
    let mut found = Vec::new();
    for Entry { id, at } in wanted {
        let same = |i: &&Item| i.uri() == id;
        let exact = left.iter().position(|i| same(i) && *at == Some(i.attributes.timestamp()));
        let Some(place) = exact.or_else(|| left.iter().position(same)) else { continue };
        let item = left.remove(place);
        let mut attributes = ItemAttributes::new();
        if !item.attributes.item_id().is_empty() {
            attributes.set_item_id(item.attributes.item_id().to_vec());
        }
        let mut key = Item::new();
        key.set_uri(item.uri().into());
        key.attributes = MessageField::some(attributes);
        found.push(key);
    }
    found
}

pub async fn remove(session: &Session, id: &str, items: &[Item]) -> Result<()> {
    let path = list_path(id)?;
    for part in items.chunks(PART) {
        change(session, &path, vec![remove_op(part.to_vec())]).await?;
    }
    Ok(())
}

pub async fn shift(
    session: &Session,
    id: &str,
    items: &[Item],
    before: Option<Item>,
) -> Result<()> {
    let path = list_path(id)?;
    for part in items.chunks(PART) {
        change(session, &path, vec![move_op(part.to_vec(), before.clone())]).await?;
    }
    Ok(())
}

pub async fn rename(session: &Session, id: &str, name: &str) -> Result<()> {
    change(session, &list_path(id)?, vec![name_op(name)]).await
}

pub async fn forget(session: &Session, id: &str) -> Result<()> {
    list_path(id)?;
    let mut item = Item::new();
    item.set_uri(id.into());
    change(session, &root_path(session), vec![remove_op(vec![item])]).await
}
