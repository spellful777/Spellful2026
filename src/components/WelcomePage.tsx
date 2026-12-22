import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { ArrowDown, ArrowRight, BookOpen, Compass, Heart, Leaf, LockKeyhole, MessageCircle, Moon, Sparkles, Star, Users } from 'lucide-react';
import socialLogo from '@/assets/spellful-social.webp';
import { recordHomepageMetric } from '@/lib/academy-metrics';
import { COMMUNITY_FEED } from '@/lib/community-navigation';
import type { useHomeMoon } from '@/components/HomeMoonCycle';
import '@/styles/welcome.css';

export const welcomeTitle = 'Spellful | Free Witchcraft Tools & Spiritual Social Network';
export const welcomeDescription = 'Explore free tarot, birth charts, moon calendars, spells and witchcraft lessons. Join Spellful Social, share your practice and find your Coven.';
const homeUrl = 'https://spellful.com/';
const shareImage = homeUrl + 'assets/media/pages-home-og-image-a991bb09.jpg';
const signup = '/signup?from=homepage';
const signupClick = () => recordHomepageMetric('home-signup-click');

const tools = [
  { href: '/tarot', icon: Sparkles, name: 'Free tarot reading', description: 'Draw cards, discover their meanings and reflect on your readings.', action: 'Draw your cards' },
  { href: '/birth-chart', icon: Star, name: 'Astrology & birth charts', description: 'Explore your natal chart, signs, houses and cosmic connections.', action: 'Create a birth chart' },
  { href: '/moon-calendar', icon: Moon, name: 'Moon calendar & rituals', description: 'Follow the lunar cycle and discover rituals for each phase.', action: 'Explore the moon' },
  { href: '/spells', icon: Compass, name: 'Spells & witchcraft', description: 'Discover spellcraft, intentions and practical ways to explore the craft.', action: 'Explore spells' },
  { href: '/herbs', icon: Leaf, name: 'Herbs & magical ingredients', description: 'Explore herbal correspondences and spiritual resources for your practice.', action: 'Explore the library' },
  { href: '/learn', icon: BookOpen, name: 'Witchcraft Academy', description: 'Build your knowledge with guided lessons at your own pace.', action: 'Explore lessons' },
] as const;

const socialFeatures = [
  { icon: MessageCircle, name: 'Share your practice', description: 'Post Sparks, share readings and exchange ideas in forums.' },
  { icon: Users, name: 'Find your Coven', description: 'Connect with people who share your interests and join Circles.' },
  { icon: Heart, name: 'Make meaningful connections', description: 'Follow people you love hearing from and connect through private messages.' },
] as const;

const personalFeatures = [
  { name: 'Grimoire', description: 'Save your favorite readings, spells and resources.', href: '/grimoire' },
  { name: 'Dream journal', description: 'Record dreams and explore their meaning.', href: '/dream-journal' },
  { name: 'Shadow work', description: 'Make space for guided personal reflection.', href: '/shadow-work' },
  { name: 'My Altar', description: 'Your personal spiritual dashboard and sanctuary.', href: '/command-center' },
] as const;

export default function WelcomePage({ trackView = true, showSeo = true }: {
  trackView?: boolean;
  showSeo?: boolean;
  /** Kept for compatibility with the former public-home component. */
  moon?: ReturnType<typeof useHomeMoon>;
} = {}) {
  const recorded = useRef(false);
  useEffect(() => {
    if (trackView && !recorded.current) recorded.current = recordHomepageMetric('home-view');
  }, [trackView]);

  return (
    <main className="welcome-page">
      {showSeo && <Helmet>
        <title>{welcomeTitle}</title>
        <meta name="description" content={welcomeDescription} />
        <meta property="og:title" content={welcomeTitle} />
        <meta property="og:description" content={welcomeDescription} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={homeUrl} />
        <meta property="og:image" content={shareImage} />
        <meta property="og:image:secure_url" content={shareImage} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:type" content="image/jpeg" />
        <meta property="og:image:alt" content="Spellful — Discover your cosmic self" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={welcomeTitle} />
        <meta name="twitter:description" content={welcomeDescription} />
        <meta name="twitter:image" content={shareImage} />
        <meta name="twitter:image:alt" content="Spellful — Discover your cosmic self" />
      </Helmet>}

      <section className="welcome-hero" aria-labelledby="welcome-title">
        <div className="welcome-hero-copy">
          <h1 id="welcome-title">Find your magic.<br/><span>Find your people.</span></h1>
          <p className="welcome-lead">A free spiritual community and witchcraft toolkit for witches, mystics and curious seekers.</p>
          <p className="welcome-intro">Explore tarot, astrology and the rhythms of the moon. Share what you discover, learn from others and grow a practice that feels like yours.</p>
          <div className="welcome-actions">
            <Link className="welcome-button welcome-button-primary" to={signup} onClick={signupClick}>Create a free account <ArrowRight aria-hidden="true" /></Link>
            <Link className="welcome-button welcome-button-secondary" to={COMMUNITY_FEED}>Browse the public community</Link>
          </div>
          <Link className="welcome-text-link" to="/circles?view=practice">Try this week’s ritual <ArrowRight aria-hidden="true" /></Link>
          <p className="welcome-note">No ads. No credit card required.</p>
          <a className="welcome-text-link" href="#explore">Explore free tools <ArrowDown aria-hidden="true" /></a>
        </div>
        <div className="welcome-hero-art">
          <img src="/assets/media/welcome-altar.webp" width={1050} height={591} alt="Candlelit altar with crystals, books, herbs and a moon-phase cup" fetchPriority="high" decoding="async" />
        </div>
      </section>

      <section className="welcome-social" aria-labelledby="welcome-social-title">
        <div className="welcome-social-intro">
          <img className="welcome-social-logo" src={socialLogo} width={146} height={65} alt="Spellful Social" loading="lazy" decoding="async" />
          <h2 id="welcome-social-title">Magic is better together.</h2>
          <p>Spellful Social is a space to share your spiritual journey, discover other practitioners and build genuine community.</p>
          <Link className="welcome-button welcome-button-primary" to={COMMUNITY_FEED}>Explore Spellful Social <ArrowRight aria-hidden="true" /></Link>
        </div>
        <ul className="welcome-social-features">
          {socialFeatures.map(({icon: Icon, name, description}) => (
            <li key={name}>
              <span className="welcome-icon"><Icon aria-hidden="true" /></span>
              <div><h3>{name}</h3><p>{description}</p></div>
            </li>
          ))}
        </ul>
      </section>

      <section className="welcome-section" id="explore" aria-labelledby="welcome-tools-title">
        <div className="welcome-section-heading">
          <h2 id="welcome-tools-title">Explore your craft</h2>
          <p>Discover the spiritual tools that speak to you. Start exploring without an account; some personalized features require a free account.</p>
        </div>
        <div className="welcome-tool-grid">
          {tools.map(({href, icon: Icon, name, description, action}) => (
            <Link className="welcome-tool-card" key={href} to={href}>
              <span className="welcome-icon"><Icon aria-hidden="true" /></span>
              <h3>{name}</h3>
              <p>{description}</p>
              <span className="welcome-tool-action">{action} <ArrowRight aria-hidden="true" /></span>
            </Link>
          ))}
        </div>
        <Link className="welcome-text-link mt-3" to="/seo-guides">Read our free witchcraft, tarot &amp; astrology guides <ArrowRight aria-hidden="true" /></Link>
        <div className="welcome-more-tools" aria-label="More spiritual resources">
          {[
            ['/folklore', 'Folklore'], ['/resources', 'Crystals & resources'], ['/numerology', 'Numerology'],
            ['/runes', 'Runes'], ['/dream-symbols', 'Dream symbols'], ['/horoscope', 'Horoscopes'],
          ].map(([href, label]) => <Link key={href} to={href}>{label} <ArrowRight aria-hidden="true" /></Link>)}
        </div>
      </section>

      <section className="welcome-personal" aria-labelledby="welcome-personal-title">
        <div>
          <LockKeyhole className="welcome-personal-icon" aria-hidden="true" />
          <h2 id="welcome-personal-title">A space that belongs to you.</h2>
          <p>Not everything needs to be shared. A free account gives you a personal space for your practice and reflection, alongside your social life.</p>
          <Link className="welcome-text-link" to="/privacy">Our approach to privacy <ArrowRight aria-hidden="true" /></Link>
        </div>
        <div className="welcome-personal-grid">
          {personalFeatures.map(({name, description, href}) => (
            <Link to={signup + '&redirect=' + encodeURIComponent(href)} key={href} onClick={signupClick}>
              <h3>{name} <ArrowRight aria-hidden="true" /></h3>
              <p>{description}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="welcome-access" aria-labelledby="welcome-access-title">
        <div>
          <h2 id="welcome-access-title">For every stage of your journey.</h2>
          <p>Core spiritual resources and social features are free. Creators can apply for a free creator account, and Spellful Plus offers optional profile customization.</p>
          <div className="welcome-access-links">
            <Link className="welcome-text-link" to="/creators">Creator program <ArrowRight aria-hidden="true" /></Link>
            <Link className="welcome-text-link" to="/plus" onClick={() => recordHomepageMetric('home-plus-click')}>About Spellful Plus <ArrowRight aria-hidden="true" /></Link>
          </div>
        </div>
        <div className="welcome-access-action">
          <Link className="welcome-button welcome-button-primary" to={signup} onClick={signupClick}>Join Spellful for free <ArrowRight aria-hidden="true" /></Link>
          <Link className="welcome-text-link" to="/login">Already a member? Sign in</Link>
        </div>
      </section>
    </main>
  );
}
