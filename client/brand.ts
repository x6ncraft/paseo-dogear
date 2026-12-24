// Optical sizes for the small wordmark and the larger, quieter empty state.
export const mark = {
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <rect width="24" height="24" rx="5.75" fill="#033F39"/>
  <path fill="#FDF4E0" d="M5.95 3.15H13.36L20.73 10.57V18.03C20.73 19.58 19.52 20.85 17.96 20.85H6.04C4.46 20.85 3.27 19.64 3.27 18.05V5.95C3.27 4.4 4.46 3.15 5.95 3.15Z"/>
  <path fill="#FE6301" d="M13.36 3.15C13.6 3.26 13.83 3.47 14.03 3.66L20.23 9.56C20.55 9.86 20.73 10.22 20.73 10.6C20.7 11.49 19.86 12.2 18.9 12.2H16.37C14.7 12.2 13.36 10.9 13.36 9.26Z"/>
  <circle cx="10.44" cy="9.94" r="1.03" fill="#033F39"/>
  <path fill="#033F39" d="M4.43 12.55C4.43 11.77 5.3 11.24 6.36 11.24C7.4 11.22 8.2 11.63 8.08 12.48C7.95 13.36 7.22 13.91 6.19 13.91C5.18 13.91 4.43 13.4 4.43 12.55Z"/>
  <path d="M7.01 15.45C7.88 16.04 9.37 15.52 9.92 14.4" fill="none" stroke="#033F39" stroke-width="1.01" stroke-linecap="round"/>
</svg>`,
};
export const restingMark = {
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <rect width="24" height="24" rx="5.75" fill="#033F39"/>
  <path fill="#FDF4E0" d="M6.5 3.65H13.21L20.09 10.6V17.8C20.09 19.17 18.95 20.35 17.55 20.35H6.47C5.04 20.35 3.91 19.21 3.91 17.8V6.25C3.91 4.81 5.05 3.65 6.5 3.65Z"/>
  <path fill="#FE6301" d="M13.21 3.65C13.41 3.74 13.61 3.92 13.82 4.12L19.65 9.69C19.93 9.96 20.09 10.27 20.09 10.63C20.06 11.43 19.29 12.07 18.42 12.07H16.02C14.45 12.07 13.21 10.85 13.21 9.31Z"/>
  <path d="M9.15 10.13C9.61 10.89 10.89 10.93 11.52 9.93" fill="none" stroke="#033F39" stroke-width="0.66" stroke-linecap="round"/>
  <path fill="#033F39" d="M4.5 12.51C4.5 11.82 5.27 11.36 6.19 11.36C7.13 11.34 7.83 11.69 7.73 12.45C7.62 13.21 6.96 13.74 6.06 13.74C5.19 13.74 4.5 13.26 4.5 12.51Z"/>
  <path d="M6.88 14.83C7.6 15.31 8.88 14.87 9.33 13.99" fill="none" stroke="#033F39" stroke-width="0.66" stroke-linecap="round"/>
</svg>`,
};

// The perimeter is the dial. Match Paseo's Lucide stroke for each layout.
function clock(weight: number) {
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round">
  <path d="M14.25 2H12a10 10 0 1 0 10 10V9.75Z"/>
  <path d="M14.25 2v5.5a2.25 2.25 0 0 0 2.25 2.25H22"/>
  <path d="M10.75 7.5V13l4.15 2.4"/>
</svg>`,
  };
}
export const foldedClock = clock(1.5);
export const foldedClockTouch = clock(1.75);
