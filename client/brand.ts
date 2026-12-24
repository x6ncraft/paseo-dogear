// The page corner is also the pup's ear. A larger face keeps the mark legible at 16 px.
function dogear(resting: boolean) {
  const eye = resting
    ? '<path d="M8.2 9.7q1.5 1.65 3 0" fill="none" stroke="#053F39" stroke-width="1.3" stroke-linecap="round"/>'
    : '<circle cx="9.7" cy="9.7" r="1.1" fill="#053F39"/>';
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <rect width="24" height="24" rx="5.5" fill="#053F39"/>
      <path fill="#FFF5DF" d="M6.6 3.3h6.5l7.5 7.3v6.8a3.3 3.3 0 0 1-3.3 3.3H6.6a3.3 3.3 0 0 1-3.3-3.3V6.6a3.3 3.3 0 0 1 3.3-3.3Z"/>
      <path fill="#FF7218" d="M13.1 3.3 20 9.65c1.35 1.28.34 3.35-1.33 3.35h-2.25a3.32 3.32 0 0 1-3.32-3.32Z"/>
      ${eye}
      <ellipse cx="5.9" cy="12.7" rx="2.05" ry="1.53" fill="#053F39"/>
      <path d="M6.8 15.4q1.65.95 3.05-1.1" fill="none" stroke="#053F39" stroke-width="1.25" stroke-linecap="round"/>
    </svg>`,
  };
}

export const mark = dogear(false);
export const restingMark = dogear(true);

// A clock tucked into a page, with the same ear as the wordmark.
export const foldedClock = {
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M13 2.5H6a3 3 0 0 0-3 3v13a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3V10"/>
    <path fill="#FF792E" stroke="none" d="M13 1.6 21.8 10h-5.4A3.4 3.4 0 0 1 13 6.6Z"/>
    <circle cx="10.7" cy="13.5" r="4.8"/>
    <path d="M10.7 10.8v2.9l1.9 1"/>
  </svg>`,
};
