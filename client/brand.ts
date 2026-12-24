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

// Monochrome marks for the action buttons and receipts follow the host theme.
const page =
  '<path d="M13.4 2.7H6.1a3.4 3.4 0 0 0-3.4 3.4v11.8a3.4 3.4 0 0 0 3.4 3.4h11.8a3.4 3.4 0 0 0 3.4-3.4v-7.4Z"/>';
const fold =
  '<path fill="currentColor" stroke="none" d="M12.65 2.1v5.65a3.5 3.5 0 0 0 3.5 3.5h5.65v-1.1L13.7 2.1Z"/>';

function paper(content: string) {
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${page}${fold}${content}</svg>`,
  };
}

function monoPup(resting: boolean) {
  const eye = resting
    ? '<path d="M8.1 9.4q1.4 1.65 2.8 0" stroke-width="1.4"/>'
    : '<circle cx="9.65" cy="9.5" r="1.1" fill="currentColor" stroke="none"/>';
  return paper(`${eye}
    <ellipse cx="5.4" cy="12.6" rx="2.25" ry="1.65" fill="currentColor" stroke="none"/>
    <path d="M6.8 15.55q1.95 1.05 3.5-1.3" stroke-width="1.35"/>`);
}

export const receipt = monoPup(false);
export const restingReceipt = monoPup(true);
export const foldedClock = paper(`
  <circle cx="10.1" cy="13.6" r="4.45" stroke-width="1.55"/>
  <path d="M10.1 11.2v2.55l1.8 1.05" stroke-width="1.45"/>`);
