import { FiCode, FiTrendingUp, FiUsers, FiGrid, FiCheck } from "react-icons/fi";
import { useProfessions, findProfession } from "../../lib/professions";

const GROUP_ICONS = { Tech: FiCode, Business: FiTrendingUp, General: FiUsers };
const GROUP_ORDER = ["Tech", "Business", "General"];

/**
 * Choose a profession track and experience level.
 * value = { profession, experienceLevel }; onChange receives the same shape.
 */
const ProfessionPicker = ({ value, onChange, compact = false }) => {
  const { catalog, error, loading } = useProfessions();

  if (loading) {
    return <div className="h-40 animate-pulse rounded-xl bg-lav-50" aria-label="Loading interview tracks" />;
  }
  if (error) {
    return <p className="text-sm text-red-600">Could not load interview tracks. Reload the page to try again.</p>;
  }

  const selected = findProfession(catalog, value.profession);
  const set = (patch) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-2 block text-sm font-medium text-ink-700">Interview track</legend>
        <div className="space-y-3">
          {GROUP_ORDER.map((group) => {
            const items = catalog.professions.filter((p) => p.group === group);
            const Icon = GROUP_ICONS[group] || FiGrid;
            return (
              <div key={group}>
                <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
                  <Icon className="h-3.5 w-3.5" /> {group}
                </p>
                <div className={`grid gap-2 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
                  {items.map((p) => {
                    const active = value.profession === p.id;
                    return (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => set({ profession: p.id })}
                        aria-pressed={active}
                        className={`relative rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                          active
                            ? "border-lav-500 bg-lav-100/70 text-ink-900 ring-2 ring-lav-500/25"
                            : "border-ink-100 bg-white text-ink-600 hover:border-lav-300"
                        }`}
                      >
                        {active && <FiCheck className="absolute right-2 top-2 h-3.5 w-3.5 text-lav-700" />}
                        {p.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </fieldset>

      {selected && (
        <div className="rounded-xl border border-ink-100 bg-lav-50 p-3.5">
          <p className="text-sm font-semibold text-ink-900">{selected.label}</p>
          <p className="mt-0.5 text-xs text-ink-500">{selected.description}</p>
          <p className="mt-2.5 text-[11px] font-semibold uppercase tracking-wide text-ink-400">Scored on</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {Object.values(selected.sectionLabels).map((label) => (
              <span key={label} className="rounded-full border border-lav-200 bg-white px-2 py-0.5 text-[11px] font-medium text-lav-700">
                {label}
              </span>
            ))}
          </div>
        </div>
      )}

      <fieldset>
        <legend className="mb-2 block text-sm font-medium text-ink-700">Experience level</legend>
        <div className="grid grid-cols-3 gap-2">
          {catalog.levels.map((l) => {
            const active = value.experienceLevel === l.id;
            return (
              <button
                type="button"
                key={l.id}
                onClick={() => set({ experienceLevel: l.id })}
                aria-pressed={active}
                className={`rounded-xl border px-2 py-2 text-xs font-medium transition-colors ${
                  active
                    ? "border-lav-500 bg-lav-600 text-white"
                    : "border-ink-100 bg-white text-ink-600 hover:border-lav-300"
                }`}
              >
                {l.label}
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
};

export default ProfessionPicker;
