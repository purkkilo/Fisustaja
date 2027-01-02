/**
 * The views of a competition's results, also for the page's placeholder.
 * @param {{ teams?: boolean, short?: boolean }} options short: labels that fit
 *   on one row of a phone
 * @returns {{ value: string, label: string }[]} label is a translation key
 */
export const resultViews = ({ teams, short }) =>
  [
    ["normal-competition", "results-page.leaderboard", "leaderboard-short"],
    teams && ["team-competition", "team-comp", "teams-short"],
    ["biggest-fishes", "biggest-fish", "fishes-short"],
    ["biggest-fish-amounts", "biggest-amounts", "catches-short"],
    ["stats", "statistics", "stats-short"],
  ]
    .filter(Boolean)
    .map(([value, label, shortLabel]) => ({
      value,
      label: short ? `results-page.${shortLabel}` : label,
    }));
