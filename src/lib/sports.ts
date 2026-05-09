// Central sports catalog — used by onboarding, plan agent, feed agent, events filter, etc.
// Adding a new sport here flows everywhere automatically.

export type SportId = 'athletics' | 'badminton' | 'table_tennis'

export type SubSport = { id: string; label: string }

export const SPORTS: Record<SportId, { label: string; icon: string; sub_sports: SubSport[]; drills: string[] }> = {
  athletics: {
    label: 'Athletics',
    icon: 'fa-person-running',
    sub_sports: [
      { id: 'marathon', label: 'Marathon' },
      { id: 'half_marathon', label: 'Half Marathon' },
      { id: 'sprint_100m', label: '100m Sprint' },
      { id: 'sprint_200m', label: '200m Sprint' },
      { id: 'sprint_400m', label: '400m Sprint' },
      { id: 'mid_800m', label: '800m' },
      { id: 'mid_1500m', label: '1500m' },
      { id: 'mid_3000m', label: '3000m' },
      { id: 'mid_5000m', label: '5000m' },
      { id: 'mid_10000m', label: '10000m' },
      { id: 'shot_put', label: 'Shot Put' },
      { id: 'javelin', label: 'Javelin' },
      { id: 'discus', label: 'Discus' },
      { id: 'long_jump', label: 'Long Jump' },
      { id: 'high_jump', label: 'High Jump' }
    ],
    drills: ['Aerobic base run', 'Tempo intervals', 'Hill repeats', 'Strides on grass', 'Plyometric box jumps', 'Mobility & dynamic warm-up']
  },
  badminton: {
    label: 'Badminton',
    icon: 'fa-shuttlecock',
    sub_sports: [
      { id: 'singles', label: 'Singles' },
      { id: 'doubles', label: 'Doubles' },
      { id: 'mixed_doubles', label: 'Mixed Doubles' }
    ],
    drills: ['Shadow footwork (4-corner)', 'Multi-shuttle smash drill', 'Drop-and-clear pattern', 'Net kill repetitions', 'Lunge mobility', 'Wall-rebound reflex']
  },
  table_tennis: {
    label: 'Table Tennis',
    icon: 'fa-table-tennis-paddle-ball',
    sub_sports: [
      { id: 'singles', label: 'Singles' },
      { id: 'doubles', label: 'Doubles' }
    ],
    drills: ['Forehand-to-forehand rallying', 'Backhand block control', 'Serve & 3rd-ball attack', 'Forehand loop pattern', 'Footwork triangle', 'Reaction-ball drill']
  }
}

export function isValidSport(sport: string): sport is SportId {
  return sport === 'athletics' || sport === 'badminton' || sport === 'table_tennis'
}

export function isValidSubSport(sport: string, sub: string): boolean {
  if (!isValidSport(sport)) return false
  return SPORTS[sport].sub_sports.some(s => s.id === sub)
}

// Sport-specific guidance injected into agent prompts to keep advice realistic.
export function sportGuidance(sport: string): string {
  switch (sport) {
    case 'badminton':
      return 'For badminton: prioritize footwork, court coverage, and reaction time. Smash and drop variation, not just power. Plan should include shadow footwork, multi-shuttle drills, and 30-45 min match practice.'
    case 'table_tennis':
      return 'For table tennis: prioritize stroke consistency, footwork triangle, and serve variation. Plan should include forehand/backhand drilling, serve practice with 3rd-ball attack, and short match sets.'
    default:
      return 'For athletics: progressive aerobic base, controlled intensity, and adequate recovery. Avoid back-to-back high-intensity days.'
  }
}
