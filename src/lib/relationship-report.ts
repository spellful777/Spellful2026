import { Body, Ecliptic, GeoVector } from 'astronomy-engine';
import { calcAscendant, julianDay, toLonPosition, type PlanetPosition } from './astro-calculator';
import { crossChartAspects, SYNASTRY_POINTS, type SynastryPoint, type SynastryAspect } from './synastry';
import type { BirthPlace } from './birth-place';
import type { ConnectionMode, WheelReading } from './comparison-wheel';

export interface Birth {
  name: string;
  date: string;
  time: string;
  place: BirthPlace;
  instant: Date;
}
type Points = Record<SynastryPoint, PlanetPosition>;
export interface ReportEntry { title: string; text: string }
export interface ReportSection { title: string; intro?: string; entries: ReportEntry[] }
export interface RelationshipReport {
  title: string; mode: ConnectionMode; people: string[]; birthLines: string[];
  overview: string; wheel: WheelReading; placements: string[][]; sections: ReportSection[];
}
const bodies = {sun:Body.Sun, moon:Body.Moon, mercury:Body.Mercury, venus:Body.Venus, mars:Body.Mars,
  jupiter:Body.Jupiter, saturn:Body.Saturn, uranus:Body.Uranus, neptune:Body.Neptune, pluto:Body.Pluto};
const mod = (n: number) => ((n % 360) + 360) % 360;
function birthPoints(b: Birth): Points {
  const d = b.instant;
  const jd = julianDay(d.getUTCFullYear(), d.getUTCMonth()+1, d.getUTCDate(),
    d.getUTCHours() + d.getUTCMinutes()/60 + d.getUTCSeconds()/3600);
  const entries = SYNASTRY_POINTS.map(key => {
    const angle = key === 'ascendant' ? calcAscendant(jd, b.place.latitude, b.place.longitude)
      : Ecliptic(GeoVector(bodies[key], d, true)).elon;
    return [key, toLonPosition(mod(angle), false)];
  });
  return Object.fromEntries(entries);
}
const label = (key: string) => key === 'ascendant' ? 'Rising' : key[0].toUpperCase() + key.slice(1);
const where = (p: PlanetPosition) => p.sign + ' ' + p.degree + '°' + String(p.minute).padStart(2,'0') + '′';
const pointRole: Record<SynastryPoint,string> = {
  sun:'sense of purpose', moon:'need for comfort', mercury:'way of making sense of things', venus:'way of showing appreciation',
  mars:'impulse to act', jupiter:'sense of possibility', saturn:'need for structure', uranus:'need for independence',
  neptune:'imagination', pluto:'relationship to power and change', ascendant:'first response to the world',
};
const signStyle = ['taking the first step','setting a steady pace','asking questions out loud','protecting what feels close',
  'offering warmth openly','noticing the practical details','considering both sides','looking below the surface',
  'seeking a wider perspective','making a workable plan','trying an independent approach','tuning in to the mood'];
const aspectMeaning: Record<string,string> = {
  Conjunction:'The two impulses arrive together. It can feel like instant recognition, although it may be hard to tell whose need is setting the pace.',
  Sextile:'There is an opening to work together here. Someone usually has to make the first invitation before that ease becomes visible.',
  Square:'These instincts can interrupt each other. A moment one person experiences as helpful may land as pressure on the other.',
  Trine:'These responses can fall into a familiar rhythm. Its ease is easy to overlook until you describe what the other person does that helps.',
  Opposition:'Each person may voice one end of the same question. Trading roles occasionally can keep either person from carrying that position alone.',
  Quincunx:'You may read the same moment through different cues. Small, explicit adjustments can help more than assuming the other person caught a hint.',
};
// Observable examples help translate a planet pair into a conversation the two people can actually have.
const pairExamples: Record<string,string> = {
  'moon-sun':'Notice what happens when one person shares a personal win while the other is having a difficult day. Can celebration and comfort both fit in the conversation?',
  'moon-moon':'Compare what each of you reaches for after a draining week. Quiet company and an invitation out can both be bids for care.',
  'mercury-moon':'After a hard conversation, one of you might remember the exact words while the other remembers the tone. Ask what stayed with each of you.',
  'moon-venus':'When one person offers a treat or a kind gesture, check what the other actually needs in that moment.',
  'mars-moon':'A quick offer to fix a problem can feel bracing to someone who is still feeling it. Ask whether to sit together or take action.',
  'moon-saturn':'A dependable routine can be reassuring. Check whether advice or a reminder feels supportive when someone is already stretched.',
  'moon-pluto':'Trust may deepen when the quieter person gets to set the pace of a difficult disclosure.',
  'moon-uranus':'A last-minute change can feel freeing to one person and unsettling to the other. Name what should stay predictable.',
  'mercury-mercury':'Try explaining the same experience separately. Notice who starts with a detail, a feeling, or the big picture.',
  'mercury-saturn':'A pause before answering may mean careful thought. Agree on when to revisit an unfinished conversation.',
  'mars-mercury':'A lively debate can change tone quickly. Notice when curiosity turns into trying to win.',
  'mercury-neptune':'If a message feels ambiguous, repeat back what you heard before filling in the missing meaning.',
  'mars-venus':'Pay attention to who usually makes the invitation and who names what sounds enjoyable. Trading those roles can reveal preferences.',
  'venus-venus':'Try planning the same afternoon independently. Where your choices overlap can show what makes time together feel special.',
  'jupiter-venus':'Generosity can look like encouragement, a gift, or a bigger plan. Ask which offer actually feels good to receive.',
  'saturn-venus':'A standing plan can carry as much meaning as a spontaneous gesture. Ask what makes appreciation feel dependable.',
  'neptune-venus':'Each person might supply a beautiful intention the other never actually voiced. Let them describe it in their own words.',
  'mars-mars':'When a plan stalls, notice whether both people reach for the controls or wait for the other to act.',
  'mars-saturn':'If one wants to start and the other wants a plan, choose a first step small enough to try and clear enough to evaluate.',
  'mars-uranus':'Leave room to change course, and agree on what needs a heads-up before either person changes a shared plan.',
  'jupiter-saturn':'One person may see the opening while the other sees the work it would take. Give each a turn shaping the first step.',
  'jupiter-sun':'Notice which ambitions grow easier to name in each other’s company. Ask whether the next step calls for encouragement or practical help.',
  'saturn-sun':'Feedback about a shared plan may land as a judgment about the person proposing it. Separate the idea from the person offering it.',
  'ascendant-sun':'First impressions may track some parts of the other person closely and miss others. Ask what took longer to discover.',
};
const houseSubjects = ['identity and first impressions','values, resources and self-worth','conversation and nearby life','home, history and belonging',
  'play and creative expression','daily routines and practical help','partnership and negotiation','trust and shared resources',
  'learning, travel and belief','ambition and public life','community and shared hopes','privacy, rest and unspoken feelings'];
const houseExamples = ['how you feel walking into a room together','what feels worth spending time or money on','the rhythm of your messages',
  'who gets invited into your private world','which plans feel genuinely fun','how you divide the small jobs','how you make a decision together',
  'when you feel ready to share something vulnerable','what you want to learn together','how you celebrate a milestone','where you feel welcome among each other’s friends',
  'when quiet company feels better than advice'];

const themes: { titles: [string,string]; planets: SynastryPoint[]; romantic: string; friendship: string; prompts: [string,string] }[] = [
  { titles:['Emotional safety','Showing up for each other'], planets:['moon','sun','venus'], romantic:'Emotional closeness often turns on how quickly each person seeks reassurance after a difficult day.', friendship:'Support can mean making room to vent, offering a distraction, or helping with something practical.',
    prompts:['When one of us is overwhelmed, what makes it easier to let the other close?','When you text me after a hard day, how can I tell what kind of company you want?'] },
  { titles:['Conversation and repair','Conversation and misunderstandings'], planets:['mercury','moon','saturn'], romantic:'The timing of a conversation can shape whether a sensitive subject feels like an invitation or a demand.', friendship:'A friend who thinks aloud can sound decided to someone who speaks only after reflecting.',
    prompts:['How should we signal that we need time and will come back to the conversation?','When a message sounds sharper than intended, how would you like me to check in?'] },
  { titles:['Attraction and affection','Play and creative chemistry'], planets:['venus','mars','sun'], romantic:'Venus describes what feels inviting. Mars describes initiative. Together they offer a way to talk about pace, desire and mutual enthusiasm.', friendship:'Venus describes enjoyment and Mars describes initiative. Together they can show who starts an adventure and what makes it worth repeating.',
    prompts:['What invitation makes it easy for you to say either yes or no?','Which plans should we leave spontaneous, and which do we both want on the calendar?'] },
  { titles:['Trust and boundaries','Reliability and boundaries'], planets:['saturn','moon','pluto'], romantic:'Trust builds through small agreements about privacy, time and what each person can promise.', friendship:'One friend may hear a tentative plan as a promise. Naming the difference can protect both people’s energy.',
    prompts:['Which commitment helps you feel secure while leaving room for yourself?','How much notice helps if one of us needs to change a plan?'] },
  { titles:['Conflict and independence','Disagreements and space'], planets:['mars','mercury','uranus'], romantic:'A quick response can feel honest to one person and overwhelming to the other. Repair starts with noticing that difference.', friendship:'Even close friends may need different amounts of contact. A change in tempo is worth discussing before guessing what it means.',
    prompts:['What would a fair pause look like in the middle of a disagreement?','How can we ask for space and still make the friendship feel steady?'] },
  { titles:['Shared direction','Growing together'], planets:['jupiter','sun','saturn'], romantic:'Big plans become easier to discuss when each person can distinguish a dream from a commitment.', friendship:'A friendship can grow through shared projects and also through cheering on very different paths.',
    prompts:['What would be a small first step toward something we both want?','What is one thing we could learn together and one goal we could support from the sidelines?'] },
];

export function buildRelationshipReport(first: Birth, second: Birth, mode: ConnectionMode): RelationshipReport {
  const people = [first.name.trim() || 'Person A', second.name.trim() || 'Person B'];
  if (people[0] === people[1]) { people[0] += ' (A)'; people[1] += ' (B)'; }
  const [a,b] = [birthPoints(first), birthPoints(second)];
  const ordered = crossChartAspects(a,b).sort((x,y) => x.orb-y.orb);
  const personal = (p:string) => ['sun','moon','mercury','venus','mars','ascendant'].includes(p);
  const personalContacts = ordered.filter(c => personal(c.planet1) || personal(c.planet2));
  const focus = personalContacts[0] ?? ordered[0];
  const nameContact = (c: SynastryAspect) => people[0] + '’s ' + label(c.planet1) + ' ' + c.type.toLowerCase() + ' ' + people[1] + '’s ' + label(c.planet2);
  const explain = (c: SynastryAspect) => {
    const p = c.planet1 as SynastryPoint, q = c.planet2 as SynastryPoint;
    const example = pairExamples[[p,q].sort().join('-')];
    return people[0] + '’s ' + label(p) + ' in ' + a[p].sign + ' expresses their ' + pointRole[p] + ' through ' + signStyle[a[p].signIndex] + '. ' +
      people[1] + '’s ' + label(q) + ' in ' + b[q].sign + ' emphasizes ' + signStyle[b[q].signIndex] + ' in their ' + pointRole[q] + '. ' +
      aspectMeaning[c.type] + (example ? ' ' + example : '');
  };
  const modeIndex = mode === 'romantic' ? 0 : 1;
  const title = mode === 'romantic' ? 'Romantic compatibility' : 'Friendship compatibility';
  const readings = themes.map(t => {
    const matches = ordered.filter(c => t.planets.includes(c.planet1 as SynastryPoint) && t.planets.includes(c.planet2 as SynastryPoint));
    // Prefer a contact involving the theme's defining planet (e.g. Mercury in communication).
    const contact = matches.find(c => c.planet1 === t.planets[0] || c.planet2 === t.planets[0]) ?? matches[0];
    const key = t.planets[0];
    const evidence = contact ? nameContact(contact) + ' (' + contact.orb.toFixed(1) + '° orb). ' + explain(contact)
      : people[0] + '’s ' + label(key) + ' in ' + a[key].sign + ' leans toward ' + signStyle[a[key].signIndex] + '. ' +
        people[1] + '’s ' + label(key) + ' in ' + b[key].sign + ' emphasizes ' + signStyle[b[key].signIndex] + '. These placements give you a starting point even without a close contact in this group.';
    return { title:t.titles[modeIndex], entries:[
      { title:'In your charts', text:evidence }, {title:'In everyday life',text:t[mode]}, {title:'Ask each other',text:t.prompts[modeIndex]},
    ] };
  });
  const overlay = (visitor: Points, host: Points, visitorName: string, hostName: string): ReportSection => ({
    title:visitorName + ' in ' + hostName + '’s houses',
    intro:'A house describes where a theme can show up in the other person’s life.',
    entries: (Object.keys(bodies) as (keyof typeof bodies)[]).map(key => {
      const house = Math.floor(mod(visitor[key].longitude-host.ascendant.longitude)/30);
      return { title:label(key) + ' · House ' + (house+1), text:visitorName + '’s ' + pointRole[key] + ' touches ' +
        hostName + '’s experience of ' + houseSubjects[house] + '. You might notice this in ' + houseExamples[house] + '.' };
    }),
  });
  const midpoint = (key:'sun'|'moon'|'mercury'|'venus'|'mars') => {
    const delta = mod(b[key].longitude-a[key].longitude+180)-180;
    return toLonPosition(mod(a[key].longitude + delta/2),false);
  };
  const short = (chart:Points) => SYNASTRY_POINTS.map(k => Math.round(chart[k].longitude*10)%3600/10);
  return {
    title, mode, people, birthLines:[first,second].map((birth,i) => people[i] + ' · ' + birth.date + ' at ' + birth.time +
      ' · ' + birth.place.label + ' · ' + birth.place.zone + ' (' + birth.instant.toISOString().slice(11,16) + ' UTC)'),
    overview: focus ? 'Start with ' + nameContact(focus) + ', one of your closest personal contacts at ' + focus.orb.toFixed(1) +
      '° from exact. ' + explain(focus) : 'Start with the two sets of placements and explore how the same planet speaks through different signs.',
    wheel:{ type:'synastry',mode,inner:short(a),outer:short(b) },
    placements:SYNASTRY_POINTS.map(p => [label(p), where(a[p]), where(b[p])]),
    sections:[...readings,overlay(a,b,people[0],people[1]),overlay(b,a,people[1],people[0]),{
      title:'The composite chart',intro:'The shorter-arc midpoint between matching planets offers a symbolic reading of the relationship as a unit.',
      entries:(['sun','moon','mercury','venus','mars'] as const).map(key => {
        const p = midpoint(key);
        return {title:'Composite ' + label(key) + ' · ' + where(p),text:'Read this as the connection’s ' + pointRole[key] +
          '. In ' + p.sign + ', the shared pattern emphasizes ' + signStyle[p.signIndex] + '.'};
      }),
    },{
      title:'Cross-chart aspects (' + ordered.length + ')',intro:'The orb measures how far a contact is from its exact angle. Smaller orbs appear first. Contacts involving two slow-moving planets may be shared by many people born around the same years.',
      entries:ordered.map(c => ({title:nameContact(c) + ' · ' + c.orb.toFixed(1) + '° orb',text:explain(c)})),
    },{
      title:'How to read this chart',entries:[
        {title:'Positions and houses',text:'Spellful calculates ten tropical, geocentric planet positions at each birth instant with Astronomy Engine. The eastern horizon sets the rising sign. Equal houses begin there and span 30° each. Birth time and birthplace affect the angles and house overlays.'},
        {title:'Reading the wheel',text:'The inner gold ring represents ' + people[0] + ' and the outer lavender ring represents ' + people[1] + '. The two-letter labels run from Su (Sun) to Pl (Pluto), with As marking the Ascendant. Guide lines connect up to eight close major contacts involving a personal planet.'},
        {title:'Aspect limits',text:'Conjunctions, trines and oppositions use up to 8° of orb. Squares use 7°, sextiles 6° and quincunxes 3°. Treat this reading as a starting point for reflection. Your experience of the relationship gives each interpretation its context.'},
      ],
    }],
  };
}
