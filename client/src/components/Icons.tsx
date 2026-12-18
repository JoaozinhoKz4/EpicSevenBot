// Ícones padrão de status, sets e slots (mesmos do Fribbels Optimizer).
import { SET_PT, SLOT_PT, STAT_PT } from "../constants";

export function StatIcon({ stat, size = 16 }: any) {
  return (
    <img
      className="ico ico-stat"
      src={`/icons/stats/${stat}.png`}
      width={size}
      height={size}
      alt={STAT_PT[stat] || stat}
      title={STAT_PT[stat] || stat}
    />
  );
}

export function SetIcon({ set, size = 20 }: any) {
  return (
    <img
      className="ico ico-set"
      src={`/icons/sets/${set}.png`}
      width={size}
      height={size}
      alt={SET_PT[set] || set}
      title={SET_PT[set] || set}
    />
  );
}

export function SlotIcon({ slot, size = 22 }: any) {
  return (
    <img
      className="ico ico-slot"
      src={`/icons/gear/${slot}.png`}
      width={size}
      height={size}
      alt={SLOT_PT[slot] || slot}
      title={SLOT_PT[slot] || slot}
    />
  );
}
