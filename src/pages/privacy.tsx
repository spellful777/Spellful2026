import { useEffect, useState } from 'react';
import { Helmet } from '@dr.pogodin/react-helmet';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';

const markdown = `# <span data-field="businessName" data-type="text" data-editable="true">Spellful</span> Privacy Notice

This notice covers the Spellful website, app and companion features. What we receive depends on the features you use and the information you choose to share.

## Your account and content

**Account and profile.** We use your email address, sign-in details, name and profile information to run your account. If you connect a sign-in provider, we receive the account details it shares. We also process verification requests, session details, support messages and safety reports to help you sign in, respond to requests and prevent abuse.

**Community and messages.** We store posts, comments, uploaded media, reactions, connections and privacy choices. Your profile and posts can be public, depending on your settings and audience. When you join, you choose Public or Private before your profile is shown to anyone. Public is selected to begin with. Others can copy or reshare what they see. Your device encrypts one-to-one text before sending it. We store the encrypted text, participant IDs and timestamps. Group messages, shared cards and system notices are readable by Spellful. Optional inbox notes are also readable by Spellful. We show them to eligible Coven friends for up to 24 hours and regularly remove expired notes. Unread reminders you set are stored on this device. When you report a message, staff receive your reason, any details you provide and information identifying the message and participants.

**Groups and safety.** Group messages and guestbook entries are readable by the service. A report can share the selected item, its author, your identity and your notes with authorized reviewers. A one-to-one message report uses the message reference and the details you choose to provide. Before posting, our server checks some text for threats, slurs, sexual solicitation and scams. To report safety issues, contact support@spellful.com.

**Moving private messages.** Your browser stores a messaging key for your account. Before you change devices or clear browser data, go to Messages → Settings → Back up messaging key. Save the encrypted backup and recovery code separately. Use both to link a new device. Resetting the key changes it across your account and can make older messages unreadable for both participants. Anyone with both can read your private messages if they also obtain the encrypted history. Spellful cannot recover a lost private key.

**Personal practice.** We store entries, notes and readings you save to your account, including private Grimoire entries. These can reveal personal beliefs or experiences. We use the birth dates, times, places and signs you provide for astrology features. Birth chart cities come from our own list. If your town is not on it, we send the town name you typed to OpenStreetMap’s Nominatim service to find it. When you share a chart, we may record your account, the destination platform and the time.

**Spellful Plus.** Apple processes App Store payments. For purchases and restores, we use an account token and Apple’s signed transaction details to link your subscription to your account. We store transaction and product identifiers, subscription status, expiry and purchase updates to manage access. Apple handles your payment card details.

## On your device

- **Camera, photos and microphone.** You can choose photos and videos for posts or your profile. Recording a video with sound can use the microphone. Media you upload goes to Spellful.
- **Location.** Live Sky can use your current position with permission to calculate the sky on your device. You can also enter coordinates manually.
- **Motion and sound.** Optional tilt and shake controls process motion readings on your device. Spellful generates sound effects and ambient sounds locally without using the microphone. Sensory preferences stay on that installation.
- **Offline saves.** If you select public Tarot meanings or spread guides for offline use, Spellful stores their identifiers locally. Other people using that device may see your choices even after sign-out. You can remove selections or clear them all in [Offline guides](/grimoire?view=offline).
- **Private spaces.** If you enable the device lock, iOS checks Face ID, Touch ID or your passcode. Spellful receives the result without receiving your biometric data or passcode. The lock covers selected screens on that device. It does not change how your account data is stored or accessed elsewhere.
- **Widgets and timers.** Weekly practice checkmarks stay on your device. Where available, Spellful shares the week and ritual count with its widget on your device. Live Activities can display a timer on the Lock Screen. Anyone who can see your screen may see these details.

- **Before you join.** If you choose to save a reading, chart or answer before creating an account, it waits on this device so it is there when you return. That can include your tarot question or birth details. It is not sent to Spellful until you join, it is removed once used and it expires after a day.

## Notifications

Local daily and moon reminders are scheduled on your device. They can continue after sign-out. Apple Watch reminders have separate controls.

If you enable iPhone alerts for Coven invitations and replies, our server associates an Apple push token with your signed-in session. We send the token and a generic alert to Apple for delivery. These alerts omit member names and message text. Turning off those alerts in Spellful removes the registration for that session. If you subscribe to web push, we store your browser’s delivery address and subscription keys with your signed-in session.

## Website, usage and service providers

Google Play processes Android purchases and payment details. Spellful sends Google an account identifier when you start a purchase. Our server uses the purchase token to verify the subscription with Google and stores a fingerprint of that token, your Spellful account ID, subscription status, expiry, verification time and whether the purchase was a test. Google sends updates so we can reflect renewals, refunds and other subscription changes.

We use cookies for sign-in and local storage for preferences and recent pages. Our servers process IP addresses, browser details and activity such as sign-ins and visits to support security and online status. Service providers can receive information needed to host Spellful, deliver email or verification codes and provide features you request. Loading fonts from Google also sends your browser’s request to Google.

With your website analytics opt-in, Spellful measures discovery, requests, replies and connection milestones during the first 14 days after verification. We use a temporary account flag to prevent duplicate milestones. Aggregate counters exclude text, handles, account identifiers and search terms. Revoking the choice stops optional measurement. It cannot reverse anonymous totals. We keep separate operational safety counters for reports, blocks, mutes and response times.

Where offered, optional Airo C2 analytics loads on the website only after you opt in. Spellful reports visits to selected public pages. These events exclude search terms, account identifiers and button text. Your browser also sends network information, including your IP address, when loading the analytics script. The native app skips this website analytics feature.

You can manage cookies in your browser. Clearing local data may sign you out and remove saved preferences.

## Your choices

- In [My Account](/account), open **Privacy** to change marketing email preferences or download a copy of selected account data. The export includes profile, post, reply and connection data. You may still receive account and security messages.
- To [request account deletion](/account/security?manage=deletion), select **Request account deletion** and confirm with your password. If you don’t have a password, we email you a code instead. You can cancel during the 30-day grace period. When deletion is finalized, shared direct message threads disappear for both participants. Copies saved by others outside Spellful can remain. Deleting a message just for yourself leaves the other participant’s copy available. Contact us if you cannot use this option. Manage any App Store subscription separately through Apple.
- Review [profile visibility and messaging permissions](/account/privacy) and choose the audience before posting.
- Open [Sensory experience](/account/sensory) to change motion and sound settings and, on supported devices, the privacy lock, reminders and community alerts. You can also review permissions in your device settings.

## Other disclosures

We may preserve or disclose information to respond to legal process, protect people’s safety, investigate abuse or respond to your requests.

### Merger, Sale, or Other Asset Transfers

We may transfer your information to service providers, advisors, potential transactional partners, or other third parties in connection with the consideration, negotiation, or completion of a corporate transaction in which we are acquired by or merged with another company or in which we sell, liquidate, or transfer all or a portion of our assets. The use of your information following any of these events will be governed by the same general provisions of this Privacy Notice.

### Consent

We may also disclose your information with your permission.

## Third-Party Content

Our Services may contain links to other websites, products, or services that we do not own or operate. We are not responsible for the content provided by, or the privacy practices of, these third parties. Please be aware that this Privacy Notice does not apply to your activities on these third-party services or any information you disclose to these third parties. We encourage you to read their privacy policies before providing any information to them.

## Security

We make reasonable efforts to protect your information by using administrative, technological, and physical safeguards designed to improve the security of the information we maintain and protect it from accidental loss, unauthorized access or use, or any other inappropriate or unlawful processing. Because no information system can be 100% secure, we cannot guarantee the absolute security of your information.

## Children's Privacy

<span data-section="children" data-section-when="true" data-hidden="true" style="display:none">
We comply with the Children's Online Privacy Protection Act (COPPA), in addition to other US privacy laws, with respect to any Personal Information we collect or use from children under the age of 13. If you have questions about how we handle children's data, you can contact us at <span data-field="email" data-type="email" data-editable="true">legal@spellful.com</span>.
</span>
<span data-section="children" data-section-when="false">
Spellful is for people 13 and older, and no part of our Services is directed toward children. We ask you to confirm your age when you join. We do not knowingly collect, maintain, or use information from children under 13. If we learn that a child under 13 has an account, we close it and delete its information. To tell us about one, contact us at <span data-field="email" data-type="email" data-editable="true">legal@spellful.com</span>.
</span>

## International Visitors

Our Services are hosted in the United States and intended for use by individuals located within the United States. If you choose to use the Services from the European Union or other regions of the world with laws governing data collection and use that may differ from U.S. law, please note that you are transferring your information outside of those regions to the United States for storage and processing. Also, we may transfer your data from the U.S. to other countries or regions in connection with operating the Services and storing or processing data. By using our Services, you consent to the transfer, storage, and processing of your information as described in this Privacy Notice.

## Changes to this Privacy Notice

We will post any adjustments to the Privacy Notice on this page, and the revised version will be effective when it is posted. If we make material changes, we may notify you via a notice posted on our website or another method. We encourage you to read this Privacy Notice periodically to stay up to date about our privacy practices.

## Account deletion

You can request deletion of your Spellful account from the [account settings on our website](https://spellful.com/account) or in the app. Open **Security** and choose **Request account deletion**. If you cannot sign in, [email the privacy team to request account deletion](mailto:legal@spellful.com?subject=Spellful%20account%20deletion). The app explains a 30-day cancellation period. After that period, the account becomes eligible for the scheduled deletion process.

Cancel a Google Play subscription in [Google Play subscriptions](https://play.google.com/store/account/subscriptions). Cancel an App Store subscription in your Apple subscription settings. Deleting your Spellful account and canceling a store subscription are separate actions.

## Contact Us

For questions about this notice, help with your account, or requests about your information, email <span data-field="email" data-type="email" data-editable="true">legal@spellful.com</span>.

Last updated December 26, 2026
`;

const components = {
  h1: (props: React.HTMLAttributes<HTMLHeadingElement>) => <h1 className="text-2xl font-bold mt-8 mb-4" {...props} />,
  h2: (props: React.HTMLAttributes<HTMLHeadingElement>) => <h2 id={props.children === 'Account deletion' ? 'delete-account' : undefined} className="text-xl font-bold mt-8 mb-3" {...props} />,
  h3: (props: React.HTMLAttributes<HTMLHeadingElement>) => <h3 className="text-lg font-bold mt-6 mb-2" {...props} />,
  p: (props: React.HTMLAttributes<HTMLParagraphElement>) => <p className="my-4 leading-relaxed" {...props} />,
  ul: (props: React.HTMLAttributes<HTMLUListElement>) => <ul className="my-4 ml-6 list-disc" {...props} />,
  ol: (props: React.HTMLAttributes<HTMLOListElement>) => <ol className="my-4 ml-6 list-decimal" {...props} />,
  li: (props: React.HTMLAttributes<HTMLLIElement>) => <li className="my-1" {...props} />,
  a: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a className="underline underline-offset-4" {...props} />,
  // Pass inline HTML spans through verbatim so the editable-field and section
  // markup (data-field / data-section / data-hidden / style) survives into the
  // DOM. Inert in the published build; the preview dev-tools decorate them.
  span: (props: React.HTMLAttributes<HTMLSpanElement>) => <span {...props} />,
};

const PAGE_TITLE = 'Privacy Policy';
const META_DESCRIPTION = 'Our privacy policy explains what personal information we collect, how we use it, and your rights.';

function AnalyticsChoice() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const sync = () => setAvailable(typeof window.revokeAnalyticsConsent === 'function');
    sync();
    window.addEventListener('cookie-consent-changed', sync);
    return () => window.removeEventListener('cookie-consent-changed', sync);
  }, []);
  if (!available) return null;
  return (
    <button type="button" className="mt-3 min-h-11 underline underline-offset-4"
      onClick={() => window.revokeAnalyticsConsent?.()}>
      Change website analytics choice
    </button>
  );
}

export default function PrivacyPage() {
  return (
    <div className="container mx-auto px-4 py-12 max-w-4xl">
      <Helmet>
        <title>{PAGE_TITLE}</title>
        <meta name="description" content={META_DESCRIPTION} />
        <meta name="robots" content="noindex,follow" />
      </Helmet>
      <article className="max-w-none">
        <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]} components={components}>{markdown}</ReactMarkdown>
        <AnalyticsChoice />
      </article>
    </div>
  );
}
