import { useState } from "react";
import { setFamilies, useSavedFamilies } from "../store";
import type { GameFamily, GamePlayer, RosterFamily } from "../types";
import { Check, Sheet, Toggle } from "../ui";

export function FamiliesSheet({
  players,
  families,
  saved,
  onClose,
}: {
  players: GamePlayer[];
  families: GameFamily[];
  saved: RosterFamily[];
  onClose: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const suggested = saved.length > 0;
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
        />
      ))}

      {editing === "new" ? (
        <FamilyDraft
          players={players}
          families={families}
          onCancel={() => setEditing(null)}
          onSave={(family) => {
            setFamilies([...families, family]);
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
}: {
  family: GameFamily;
  players: GamePlayer[];
  families: GameFamily[];
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(family.name);
  const [ids, setIds] = useState(family.memberIds);
  const names = family.memberIds.map((id) => players.find((p) => p.id === id)?.name).filter(Boolean);

  function commit(nextIds: string[], nextName: string) {
    const trimmed = nextName.trim() || family.name;
    if (nextIds.length < 2) {
      setFamilies(families.filter((item) => item.id !== family.id));
      onClose();
      return;
    }
    setFamilies(families.map((item) => (item.id === family.id ? { ...item, name: trimmed, memberIds: nextIds } : item)));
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
        <button type="button" className="btn" onClick={() => commit(ids, name)}>
          Save
        </button>
        <button type="button" className="linkish danger" onClick={() => setFamilies(families.filter((item) => item.id !== family.id))}>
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
  players: GamePlayer[];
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
  players: GamePlayer[];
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

function suggestFrom(saved: RosterFamily[], players: GamePlayer[]): GameFamily[] {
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
