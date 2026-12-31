import {
  ArrowsClockwiseIcon,
  FolderPlusIcon,
  FolderSimpleIcon,
  HeartIcon,
  LightningIcon,
  PlusIcon,
  TagIcon,
  TrashIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useFits } from "@/components/Guided";
import { Head } from "@/components/Head";
import { Pick } from "@/components/MixEditor";
import { Button, Field, IconButton, Toggle } from "@/components/ui";
import {
  addFolder,
  applyRules,
  changeFolder,
  dropFolder,
  lookInto,
  useFolders,
} from "@/lib/folders";
import { count } from "@/lib/format";
import { change, cleanTag, makeList, useOwn, type Watched } from "@/lib/own";
import { BYS, fits, HOWS, howsFor, isNumber, lastOf, type Rule } from "@/lib/rules";
import { toast, useUi } from "@/lib/ui";
import { done } from "@/lib/undo";
import { Page } from "./parts";

function Folder({ folder }: { folder: Watched }) {
  const state = useFolders((s) => s[folder.path]) ?? {};
  const say = state.busy
    ? "Looking for new music"
    : state.missing
      ? "Not here right now. Its songs come back with it"
      : [
          state.all === undefined ? "" : count(state.all, "song"),
          state.still ? "looked at every ten minutes" : "new music comes in by itself",
        ]
          .filter(Boolean)
          .join(", ");
  return (
    <div className="folder-row" data-off={state.missing || undefined}>
      {state.missing ? (
        <WarningCircleIcon size={26} weight="light" />
      ) : (
        <FolderSimpleIcon size={26} weight="light" />
      )}
      <span title={folder.path}>
        <b>{lastOf(folder.path)}</b>
        <small>{`\u200e${folder.path}`}</small>
        <em data-busy={state.busy || undefined}>{say}</em>
      </span>
      <span className="folder-lists">
        Every folder in it is a playlist
        <Toggle
          label="Every folder in it is a playlist"
          on={folder.lists}
          onChange={(lists) => changeFolder(folder.path, { lists })}
        />
      </span>
      <IconButton label="Look again" onClick={() => void lookInto(folder.path)}>
        <ArrowsClockwiseIcon size={18} weight="light" />
      </IconButton>
      <IconButton
        label="Stop watching"
        onClick={() =>
          done(
            `${lastOf(folder.path)} is not watched any more. Its songs stay here.`,
            lastOf(folder.path),
            dropFolder(folder.path),
          )
        }
      >
        <TrashIcon size={18} weight="light" />
      </IconButton>
    </div>
  );
}

const setRule = (id: string, more: Partial<Rule>) =>
  change(({ rules }) => ({ rules: rules.map((r) => (r.id === id ? { ...r, ...more } : r)) }));

function RuleRow({ rule }: { rule: Rule }) {
  const lists = useOwn((s) => s.lists);
  const files = useOwn((s) => s.files);
  const many = files.filter((f) => fits(rule, f)).length;
  const goals: [string, string][] = [
    ["", "no playlist"],
    ...lists.map((l): [string, string] => [l.id, l.title]),
    ["new", "a new playlist"],
  ];
  return (
    <div className="rule" data-off={!rule.on || undefined}>
      <div className="rule-line">
        <span>When</span>
        <Pick
          label="What to look at"
          value={rule.by}
          options={Object.entries(BYS) as [Rule["by"], string][]}
          onChange={(by) =>
            setRule(rule.id, {
              by,
              how: howsFor(by).includes(rule.how) ? rule.how : howsFor(by)[0],
            })
          }
        />
        <Pick
          label="How to compare"
          value={rule.how}
          options={howsFor(rule.by).map((h): [Rule["how"], string] => [h, HOWS[h]])}
          onChange={(how) => setRule(rule.id, { how })}
        />
        <span className="rule-what">
          <Field
            label="Words"
            placeholder={isNumber(rule.by) ? "A number" : "Words, with commas for several"}
            value={rule.what}
            onChange={(what) => setRule(rule.id, { what })}
          />
        </span>
        <small>{rule.what.trim() ? `fits ${count(many, "file")}` : ""}</small>
        <Toggle label="Rule is on" on={rule.on} onChange={(on) => setRule(rule.id, { on })} />
      </div>
      <div className="rule-line">
        <span>put it into</span>
        <Pick
          label="Playlist"
          value={rule.list ?? ""}
          options={goals}
          onChange={(id) =>
            setRule(rule.id, {
              list: id === "new" ? makeList(rule.what.trim() || "New playlist") : id || undefined,
            })
          }
        />
        <span className="rule-tag">
          <Field
            label="Tag"
            icon={<TagIcon size={15} />}
            placeholder="Tag"
            value={rule.tag ?? ""}
            onChange={(tag) => setRule(rule.id, { tag })}
          />
        </span>
        <IconButton
          label={rule.like ? "Also like it" : "Do not like it"}
          on={rule.like}
          onClick={() => setRule(rule.id, { like: !rule.like })}
        >
          <HeartIcon size={18} weight={rule.like ? "fill" : "light"} />
        </IconButton>
        <span className="ml-auto" />
        <IconButton
          label="Delete this rule"
          onClick={() => {
            const { rules } = useOwn.getState();
            change((all) => ({ rules: all.rules.filter((r) => r.id !== rule.id) }));
            done("The rule is gone", "the rule", () => change(() => ({ rules })));
          }}
        >
          <TrashIcon size={17} weight="light" />
        </IconButton>
      </div>
    </div>
  );
}

const addRule = () =>
  change(({ rules }) => ({
    rules: [
      ...rules,
      { id: `rule-${Date.now().toString(36)}`, on: true, by: "genre", how: "has", what: "" },
    ],
  }));

export function FoldersPage() {
  const watched = useOwn((s) => s.watched);
  const rules = useOwn((s) => s.rules);
  const files = useOwn((s) => s.files);
  const ready = rules.some((r) => r.on && r.what.trim() && (r.list || r.tag || r.like));
  const run = () => {
    change((all) => ({
      rules: all.rules.map((r) => (r.tag ? { ...r, tag: cleanTag(r.tag) } : r)),
    }));
    const many = applyRules(files.filter((f) => !f.missing));
    toast(many ? `${count(many, "file")} went to a new place` : "Every file is where it belongs");
  };
  return (
    <Page label="Folders and rules">
      {() => (
        <div className="folders">
          <h1 className="hero">Folders and rules</h1>
          <section>
            <Head>Folders</Head>
            <p className="folders-say">
              Zoundtrack looks into these folders for you. Save music there, and it is here a moment
              later. Your files are never moved or changed.
            </p>
            {watched.map((f) => (
              <Folder key={f.path} folder={f} />
            ))}
            <Button kind={watched.length ? "plain" : "main"} onClick={() => void addFolder()}>
              <FolderPlusIcon size={17} />
              Watch a folder
            </Button>
          </section>
          <section>
            <Head>Rules</Head>
            <p className="folders-say">
              Rules put new files where they belong: into playlists, with a tag, or with a heart. A
              file can fit several rules.
            </p>
            {rules.map((r) => (
              <RuleRow key={r.id} rule={r} />
            ))}
            <div className="folders-keys">
              <Button onClick={addRule}>
                <PlusIcon size={16} />
                New rule
              </Button>
              {ready && files.length > 0 && (
                <Button onClick={run}>
                  <LightningIcon size={16} />
                  Use them on all my files now
                </Button>
              )}
            </div>
          </section>
          <section>
            <Head>Loudness</Head>
            <Level />
          </section>
        </div>
      )}
    </Page>
  );
}

export function Level() {
  const on = useUi((s) => s.level);
  const files = useOwn((s) => s.files);
  const left = files.filter((f) => f.gain === undefined && !f.missing).length;
  if (!useFits("All my files equally loud", "loudness normalize quiet")) return null;
  return (
    <div className="set">
      <span>
        <b>All my files equally loud</b>
        <small>
          {on && left
            ? `Measures them in the background, ${count(left, "file")} left`
            : "Quiet records get louder and loud ones quieter, without crackling"}
        </small>
      </span>
      <Toggle
        label="All my files equally loud"
        on={on}
        onChange={(level) => useUi.setState({ level })}
      />
    </div>
  );
}
