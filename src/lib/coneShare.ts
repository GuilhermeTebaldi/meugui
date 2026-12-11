import { format } from 'date-fns';

const labels = {
  pt: { title: 'Medição de cone', date: 'Data da medição', sent: 'Compartilhado em', aerator: 'Aerador', name: 'cone' },
  it: { title: 'Misurazione del cono', date: 'Data della misurazione', sent: 'Condiviso il', aerator: 'Aeratore', name: 'cono' },
};

export function coneReport(language: 'pt' | 'it', date: string, values: string[], now: Date) {
  const t = labels[language];
  const measurement = t.date + ': ' + date.split('-').reverse().join('/');
  const shared = t.sent + ' ' + format(now, 'dd/MM/yyyy · HH:mm');
  const tanks = values.map((value, index) => ({ label: t.aerator + ' ' + (index + 1), value }));
  const text = [t.title, measurement, ...tanks.map(tank => tank.label + ': ' + tank.value + ' mL/L'), shared].join('\n');
  return { title: t.title, measurement, shared, tanks, text, filename: t.name + '-' + date + '.png' };
}

export function coneImage(map: HTMLImageElement, report: ReturnType<typeof coneReport>) {
  if (!map.complete || !map.naturalWidth) throw new Error('Map unavailable');
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1260;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const text = (value: string, x: number, y: number, size: number, weight = 500, color = '#35555a') => {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px Arial, sans-serif';
    ctx.fillText(value, x, y);
  };
  ctx.fillStyle = '#f5faf9';
  ctx.fillRect(0, 0, 900, 1260);
  ctx.textAlign = 'center';
  text(report.title, 450, 76, 49, 700, '#104d49');
  text(report.measurement, 450, 132, 31);
  ctx.drawImage(map, 0, 146, 900, 1020);
  report.tanks.forEach(({ label, value }, index) => {
    const x = 220 + 230 * index;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(x - 94, 398, 188, 188, 18);
    ctx.fill();
    text(label, x, 442, 28, 600);
    text(value, x, 517, 59, 700, '#006d63');
    text('mL/L', x, 560, 26);
  });
  ctx.fillStyle = '#dceeea';
  ctx.fillRect(0, 1170, 900, 90);
  text(report.shared, 450, 1225, 30, 600);
  // Keep the native share call within the original tap on mobile Safari.
  const bytes = atob(canvas.toDataURL('image/png').split(',')[1]);
  return new File([Uint8Array.from(bytes, char => char.charCodeAt(0))], report.filename, { type: 'image/png' });
}
