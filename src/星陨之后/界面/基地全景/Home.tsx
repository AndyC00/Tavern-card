import React from 'react';
const paths: Record<string, string> = {
  通过: 'M21 12a9 9 0 1 1-6-8.5M8 11l4 4L22 4',
  警告: 'M10.4 4a1.8 1.8 0 0 1 3.2 0l8.6 15a1.5 1.5 0 0 1-1.3 2H3.1a1.5 1.5 0 0 1-1.3-2zM12 9v5m0 3v.5',
  水: 'M12 2C9 7 5 11 5 15a7 7 0 1 0 14 0c0-4-4-8-7-13Zm0 16a3 3 0 0 1-3-3',
  食物: 'M3 21 17 7M7 17q-6 0-5-5 5 0 5 5Zm0 0q0 6 6 4-1-5-6-4Zm4-4Q6 13 6 7q5 0 5 6Zm0 0q0 6 6 4-1-5-6-4Zm4-4q-5 0-4-6 5 1 4 6Zm0 0q0 6 6 4 0-5-6-4Zm1-1q0-6 6-6 0 6-6 6Z',
  箭头: 'M3 12h17m-7-7 7 7-7 7',
};
export function CampIcon({ name }: { name: string }) {
  return (
    <svg className="camp-icon" aria-hidden="true" viewBox="0 0 24 24">
      <path d={paths[name]} />
    </svg>
  );
}
