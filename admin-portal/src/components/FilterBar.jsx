import { CityMark, isKnownCity } from './CityMark.jsx';

// List filters are a labeled index, not a row of menus. Each group is one
// category. The pressed item is the current value.
export function FilterBar({ groups = [], children }) {
  return <div className="ops-filters">
    {children}
    {groups.map((group) => <div className="ops-filter" key={group.label}>
      <span>{group.label}</span>
      <div role="group" aria-label={group.label}>
        {group.options.map((option) => <button
          key={option.value || 'all'}
          type="button"
          aria-pressed={group.value === option.value}
          onClick={() => group.onChange(option.value)}
        >{isKnownCity(option.value) ? <CityMark city={option.value} size={18} /> : null}{option.label}</button>)}
      </div>
    </div>)}
  </div>;
}
