// Style frames v3: the editorial scrapbook look the user pointed at (2026-12-01, Ah Meng profile and
// Mandai Wildlife Bridge infographics). Frame 0: a profile page (cream paper, ribbon, facts, prints, doodles,
// a torn green band about the game). Frame 1: a fact sheet over a full-bleed photo (serif title, label/value
// stats, a white panel of three). Facts from Wikipedia's Kusu Island article (checked 2026-12-01).
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion';
import {
  Bubble,
  Fact,
  LoopArrow,
  PaperGrain,
  Print,
  Ribbon,
  Serif,
  Sparkle,
  TornPaper,
  fonts,
  ink,
} from './scrapbook';

const Profile = () => (
  <AbsoluteFill style={{ background: ink.cream }}>
    <PaperGrain />
    <Ribbon text="Kusu Island" x={60} y={200} size={72} />
    <Fact label="Also known as" value="Pulau Tembakul" x={90} y={360} />
    <Fact label="Area" value="0.085 km²" x={90} y={470} />
    <Fact
      label="Find it"
      value="5.6 km south of mainland Singapore"
      x={90}
      y={580}
      width={470}
      icon="pin"
    />
    <div
      style={{
        position: 'absolute',
        left: 90,
        top: 760,
        width: 470,
        fontFamily: fonts.sans,
        fontWeight: 700,
        fontSize: 34,
        lineHeight: 1.35,
        color: ink.text,
      }}
    >
      Legend says a giant turtle turned itself into an island to save two shipwrecked sailors, one
      Malay and one Chinese.
    </div>
    <Print
      src={staticFile('local/aerial.jpg')}
      x={600}
      y={250}
      width={400}
      tilt={5}
      aspect={1.1}
      pennant
    />
    <Print
      src={staticFile('local/tortoise.jpg')}
      x={590}
      y={680}
      width={400}
      tilt={-4}
      aspect={1.25}
    />
    <Sparkle x={572} y={226} rotate={-30} />
    <Sparkle x={960} y={600} rotate={40} />
    <LoopArrow x1={700} y1={1040} x2={600} y2={1100} />
    <Bubble x={60} y={1010} width={540} height={210} seed={2}>
      Its hawker centre has 18 stalls, but only opens for the pilgrimage!
    </Bubble>

    <TornPaper y={1230} seed={3} />
    <Print src={staticFile('local/kusu-card.png')} x={70} y={1290} width={300} tilt={-5} />
    <Ribbon text="In Majulah" x={420} y={1300} size={58} tilt={1} />
    <div
      style={{
        position: 'absolute',
        left: 440,
        top: 1420,
        fontFamily: fonts.sans,
        color: ink.white,
      }}
    >
      <div style={{ fontWeight: 500, fontSize: 30 }}>Plays as</div>
      <div style={{ fontWeight: 700, fontSize: 42 }}>a Cabinet Member</div>
    </div>
    <Sparkle x={400} y={1600} colour={ink.white} rotate={-20} />
    <Bubble x={410} y={1540} width={580} height={200} colour={ink.white} text={ink.white} seed={5}>
      The turtle that saved two sailors now helps you build Singapore!
    </Bubble>
  </AbsoluteFill>
);

const LEGENDS = [
  { src: 'local/badang.png', name: 'Badang' },
  { src: 'local/kusu-card.png', name: 'Kusu turtle' },
  { src: 'local/redhill.png', name: 'Redhill' },
];

const FactSheet = () => (
  <AbsoluteFill style={{ background: '#2b3a2a' }}>
    <Img
      src={staticFile('local/aerial.jpg')}
      style={{
        position: 'absolute',
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        objectPosition: '45% 50%',
      }}
    />
    <AbsoluteFill
      style={{
        background: 'linear-gradient(rgba(0,0,0,0.5), rgba(0,0,0,0.15) 45%, rgba(0,0,0,0.35))',
      }}
    />
    <Serif x={70} y={190} size={168}>
      Kusu
      <br />
      Island
    </Serif>
    <Fact tone="photo" label="Area" value="0.085 km²" x={70} y={560} width={320} />
    <Fact tone="photo" label="From the city" value="5.6 km" x={420} y={560} width={300} />
    <Fact tone="photo" label="Residents" value="None" x={720} y={560} width={260} />
    <Fact
      tone="photo"
      label="Pilgrims visit in"
      value="The 9th lunar month"
      x={70}
      y={740}
      width={900}
    />
    <div
      style={{
        position: 'absolute',
        right: 40,
        top: 900,
        fontFamily: fonts.sans,
        fontWeight: 500,
        fontSize: 20,
        color: 'rgba(255,255,255,0.8)',
      }}
    >
      Photo: Bob Tan, CC BY-SA 4.0
    </div>
    <div
      style={{
        position: 'absolute',
        left: 70,
        top: 970,
        fontFamily: fonts.sans,
        fontWeight: 700,
        fontSize: 46,
        color: ink.white,
        textShadow: '0 2px 10px rgba(0,0,0,0.5)',
      }}
    >
      Legends you&apos;ll meet in Majulah
    </div>
    <div
      style={{
        position: 'absolute',
        left: 50,
        right: 50,
        top: 1060,
        background: ink.white,
        padding: '34px 20px 26px',
        display: 'flex',
        justifyContent: 'space-around',
      }}
    >
      {LEGENDS.map((l) => (
        <div key={l.name} style={{ width: 250, textAlign: 'center' }}>
          <Img
            src={staticFile(l.src)}
            style={{ width: 220, display: 'block', margin: '0 auto', borderRadius: 10 }}
          />
          <div
            style={{
              fontFamily: fonts.sans,
              fontWeight: 500,
              fontSize: 36,
              color: '#333',
              marginTop: 14,
            }}
          >
            {l.name}
          </div>
        </div>
      ))}
    </div>
  </AbsoluteFill>
);

const FRAMES = [Profile, FactSheet];

export const StyleFramesV3 = () => {
  const Frame = FRAMES[useCurrentFrame() % FRAMES.length]!;
  return <Frame />;
};
export const STYLE_V3_COUNT = FRAMES.length;
