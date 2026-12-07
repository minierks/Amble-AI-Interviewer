import { useProfessions, findProfession, findLevel, GROUP_STYLES } from "../../lib/professions";

/** Small pill showing an interview's track, e.g. "Finance · Mid level". */
const ProfessionBadge = ({ profession, level, dark = false, className = "" }) => {
  const { catalog } = useProfessions();
  const p = findProfession(catalog, profession);
  if (!p) return null;
  const l = findLevel(catalog, level);
  const style = dark ? "bg-white/10 text-white/80 border-white/15" : GROUP_STYLES[p.group] || GROUP_STYLES.General;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style} ${className}`}>
      {p.shortLabel}
      {l && <span className="font-normal opacity-75">· {l.label.split(" (")[0]}</span>}
    </span>
  );
};

export default ProfessionBadge;
