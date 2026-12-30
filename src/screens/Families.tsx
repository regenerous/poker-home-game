import { useState } from "react";
import { deleteRosterFamily, saveRosterFamily, setFamilies, useSavedFamilies } from "../store";
import type { GameFamily, GamePlayer, RosterFamily, RosterPlayer } from "../types";
import { Check, Sheet, Toggle } from "../ui";

export function FamiliesSheet({
  players,
  families,
  saved,
  onClose,
  onChange,
}: {
  players: Pick<GamePlayer, "id" | "name">[];
  families: GameFamily[];
  saved: RosterFamily[];
  onClose: () => void;
  /** When set, family edits stay in the caller instead of the live game and Settings. */
  onChange?: (families: GameFamily[]) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const write = onChange ?? setFamilies;
  const suggested = !onChange && saved.length > 0;
  const usingSaved = suggested && sameMembers(families, suggestFrom(saved, players));

  return (
    <Sheet title="Families" onClose={onClose}>
      <p className="note">One family is one payment. Anyone left unchecked settles on their own, and a player can only be in one family.</p>
      {suggested && (
        <div className="row" style={{ minHeight: 52 }}>
          <div className="grow t1">Use saved families</div>
          <Toggle on={usingSaved} label="Use saved families" onChange={useSavedFamilies} />
        </div>
      )}

      {families.map((family) => (
        <FamilyEditor
          key={family.id}
          family={family}
          players={players}
          families={families}
          open={editing === family.id}
          onOpen={() => setEditing(family.id)}
          onClose={() => setEditing(null)}
          onChange={write}
        />
      ))}

      {editing === "new" ? (
        <FamilyDraft
          players={players}
          families={families}
          onCancel={() => setEditing(null)}
          onSave={(family) => {
            write([...families, family]);
            setEditing(null);
          }}
        />
      ) : (
        <button type="button" className="btn sec2" data-testid="new-family" onClick={() => setEditing("new")} style={{ marginTop: 12 }}>
          New family
        </button>
      )}
    </Sheet>
  );
}

function FamilyEditor({
  family,
  players,
  families,
  open,
  onOpen,
  onClose,
  onChange,
}: {
  family: GameFamily;
  players: Pick<GamePlayer, "id" | "name">[];
  families: GameFamily[];
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onChange: (families: GameFamily[]) => void;
}) {
  const [name, setName] = useState(family.name);
  const [ids, setIds] = useState(family.memberIds);
  const names = family.memberIds.map((id) => players.find((p) => p.id === id)?.name).filter(Boolean);

  function commit(nextIds: string[], nextName: string) {
    const trimmed = nextName.trim() || family.name;
    if (nextIds.length < 2) {
      onChange(families.filter((item) => item.id !== family.id));
      onClose();
      return;
    }
    onChange(families.map((item) => (item.id === family.id ? { ...item, name: trimmed, memberIds: nextIds } : item)));
    onClose();
  }

  if (!open) {
    return (
      <button type="button" className="row" onClick={onOpen} style={{ width: "100%", textAlign: "left" }}>
        <div className="grow">
          <div className="t1">{family.name}</div>
          <div className="t2">{names.join(", ")}</div>
        </div>
        <span className="navbtn" style={{ minHeight: 44 }}>
          Edit
        </span>
      </button>
    );
  }

  return (
    <div className="card" style={{ marginTop: 8 }}>
      <input className="plain-field" aria-label="Family name" value={name} onChange={(e) => setName(e.target.value)} />
      <MemberChecks
        players={players}
        families={families}
        familyId={family.id}
        ids={ids}
        onToggle={(id) => setIds(ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id])}
      />
      <div className="sheet-actions">
        <button type="button" className="btn" data-testid="family-save" onClick={() => commit(ids, name)}>
          Save
        </button>
        <button type="button" className="linkish danger" onClick={() => onChange(families.filter((item) => item.id !== family.id))}>
          Dissolve family
        </button>
      </div>
    </div>
  );
}

function FamilyDraft({
  players,
  families,
  onSave,
  onCancel,
}: {
  players: Pick<GamePlayer, "id" | "name">[];
  families: GameFamily[];
  onSave: (family: GameFamily) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const [named, setNamed] = useState(false);

  function toggle(id: string) {
    const next = ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
    setIds(next);
    if (!named && next.length === 1 && !ids.length) {
      const player = players.find((item) => item.id === id);
      if (player) setName(`${player.name.split(" ")[0]} family`);
    }
  }

  return (
    <div className="card" style={{ marginTop: 12 }}>
      <input
        className="plain-field"
        aria-label="Family name"
        placeholder="Family name"
        value={name}
        onChange={(e) => {
          setNamed(true);
          setName(e.target.value);
        }}
      />
      <MemberChecks players={players} families={families} familyId="" ids={ids} onToggle={toggle} />
      <div className="sheet-actions">
        <button
          type="button"
          className="btn"
          disabled={ids.length < 2}
          onClick={() => onSave({ id: crypto.randomUUID(), name: name.trim() || "Family", memberIds: ids })}
        >
          Create family
        </button>
        <button type="button" className="btn sec2" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function MemberChecks({
  players,
  families,
  familyId,
  ids,
  onToggle,
}: {
  players: Pick<GamePlayer, "id" | "name">[];
  families: GameFamily[];
  familyId: string;
  ids: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <div style={{ marginTop: 8 }}>
      {players.map((player) => {
        const other = families.find((family) => family.id !== familyId && family.memberIds.includes(player.id));
        const on = ids.includes(player.id);
        return (
          <button
            key={player.id}
            type="button"
            className="row"
            disabled={!!other}
            onClick={() => onToggle(player.id)}
            style={{ width: "100%", minHeight: 44, textAlign: "left", opacity: other ? 0.45 : 1 }}
          >
            <span className="circle" aria-hidden style={on ? { borderColor: "transparent" } : undefined}>
              {on && <Check size={28} />}
            </span>
            <span className="grow t1">{player.name}</span>
            {other && <span className="t2">{other.name}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Edit remembered families without starting a game. Future nights pick these up by name. */
export function RosterFamilies({ families, roster }: { families: RosterFamily[]; roster: RosterPlayer[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <>
      <p className="help">Families settle as one payment. You can change them here between games, and the next game uses the saved names.</p>
      {families.map((family) =>
        editing === family.id ? (
          <RosterFamilyEditor key={family.id} family={family} families={families} roster={roster} onDone={() => setEditing(null)} />
        ) : (
          <button key={family.id} type="button" className="row" onClick={() => setEditing(family.id)} style={{ width: "100%", textAlign: "left" }}>
            <div className="grow">
              <div className="t1">{family.name}</div>
              <div className="t2">{family.memberNames.join(", ")}</div>
            </div>
            <span className="navbtn" style={{ minHeight: 44 }}>
              Edit
            </span>
          </button>
        ),
      )}
      {editing === "new" ? (
        <RosterFamilyEditor
          family={{ id: crypto.randomUUID(), name: "", memberNames: [] }}
          families={families}
          roster={roster}
          creating
          onDone={() => setEditing(null)}
        />
      ) : (
        <button type="button" className="btn sec2" data-testid="new-roster-family" onClick={() => setEditing("new")} style={{ marginTop: 12 }}>
          New family
        </button>
      )}
    </>
  );
}

function RosterFamilyEditor({
  family,
  families,
  roster,
  creating = false,
  onDone,
}: {
  family: RosterFamily;
  families: RosterFamily[];
  roster: RosterPlayer[];
  creating?: boolean;
  onDone: () => void;
}) {
  const [name, setName] = useState(family.name);
  const [members, setMembers] = useState(family.memberNames);
  const names = [...roster.map((player) => player.name), ...members.filter((member) => !roster.some((player) => player.name.toLowerCase() === member.toLowerCase()))];

  function toggle(member: string) {
    const key = member.toLowerCase();
    setMembers(members.some((item) => item.toLowerCase() === key) ? members.filter((item) => item.toLowerCase() !== key) : [...members, member]);
  }

  return (
    <div className="card" style={{ marginTop: 8, padding: 12 }}>
      <input className="plain-field" aria-label="Family name" placeholder="Family name" value={name} onChange={(event) => setName(event.target.value)} />
      <div style={{ marginTop: 8 }}>
        {names.map((member) => {
          const other = families.find(
            (item) => item.id !== family.id && item.memberNames.some((name) => name.toLowerCase() === member.toLowerCase()),
          );
          const on = members.some((item) => item.toLowerCase() === member.toLowerCase());
          return (
            <button
              key={member}
              type="button"
              className="row"
              disabled={!!other}
              onClick={() => toggle(member)}
              style={{ width: "100%", minHeight: 44, textAlign: "left", opacity: other ? 0.45 : 1 }}
            >
              <span className="circle" aria-hidden style={on ? { borderColor: "transparent" } : undefined}>
                {on && <Check size={28} />}
              </span>
              <span className="grow t1">{member}</span>
              {other && <span className="t2">{other.name}</span>}
            </button>
          );
        })}
      </div>
      <div className="sheet-actions">
        <button
          type="button"
          className="btn"
          disabled={members.length < 2}
          onClick={() => {
            saveRosterFamily({ id: family.id, name: name.trim() || "Family", memberNames: members });
            onDone();
          }}
        >
          {creating ? "Create family" : "Save"}
        </button>
        {!creating && (
          <button
            type="button"
            className="linkish danger"
            onClick={() => {
              deleteRosterFamily(family.id);
              onDone();
            }}
          >
            Delete family
          </button>
        )}
        <button type="button" className="btn sec2" onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function suggestFrom(saved: RosterFamily[], players: Pick<GamePlayer, "id" | "name">[]): GameFamily[] {
  return saved.flatMap((family) => {
    const memberIds = players
      .filter((player) => family.memberNames.some((name) => name.toLowerCase() === player.name.toLowerCase()))
      .map((player) => player.id);
    return memberIds.length >= 2 ? [{ id: family.id, name: family.name, memberIds }] : [];
  });
}

function sameMembers(a: GameFamily[], b: GameFamily[]): boolean {
  const key = (list: GameFamily[]) =>
    list
      .map((family) => [...family.memberIds].sort().join(","))
      .sort()
      .join("|");
  return key(a) === key(b);
}
