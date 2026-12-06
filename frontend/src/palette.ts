const fleetColors = ['#8B1538', '#245E91', '#157462', '#6954A0', '#98611C'];

export function getRobotColor(id: string): string {
  const index = Number(id.slice(1)) - 1;
  return Number.isInteger(index) && index >= 0
    ? fleetColors[index % fleetColors.length]
    : fleetColors[0];
}
