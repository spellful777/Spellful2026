import { Helmet } from '@dr.pogodin/react-helmet';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const markdown = `# Spellful Privacy Notice

Spellful provides spiritual tools and a member community through spellful.com and the Spellful app. This notice describes the information used to provide accounts, saved content, social features and optional Spellful Plus membership.

## Information you choose to provide

**Account and profile information.** When you register or edit your account, we receive the information you submit, such as your email address, display name, username and profile choices. Optional profile fields include a biography, pronouns, an area or location, spiritual path, interests, social links and profile images. Your privacy settings control the intended audience for profile information and social activity.

Some optional information, including spiritual practices and the content you share, can reveal personal beliefs or other sensitive details. Choose what you want to include and check the audience before sharing.

**Astrology and saved practice.** Birth-chart and compatibility tools use the birth details you enter. Information saved to your account can include dates, times, birthplaces, chart information, readings, intentions, notes, bookmarks and journal entries. Compatibility records can also contain another person's name and birth details that you supply. Only add another person's information when you have permission to do so.

**Community content and connections.** We store the posts, replies, reviews, photos, videos, reactions and other content you submit, together with the account and conversation information needed to display them. We also keep the member relationships you create, such as follows, Coven connections, blocks and message requests. Coven refers to mutual friendships; following is a separate relationship.

Publicly shared content can be viewed, copied or reshared by other people. Changing a setting or deleting the original does not remove copies someone else has already saved.

**Messages and the dream journal.** The one-to-one member messaging feature encrypts message content on the device before sending it to Spellful. We still store information needed to operate messaging, including the participating accounts, encrypted content, message times and delivery state. Group-chat messages and official or system-generated messages use different storage and are not covered by the same end-to-end encryption claim.

The dream vault encrypts protected dream fields on the device using your journal passphrase. Account information and entry metadata, such as dates and moon phases, are separate from that encrypted content. Other saved Grimoire content is not automatically covered by the dream-vault encryption. Keep your device and passphrase secure; losing the passphrase can prevent access to encrypted entries.

**Support, safety and applications.** When you contact support, report content, or apply for a creator or organization role, we receive the information and attachments you submit. We use them to respond, investigate reports or review the application.

**Purchases.** Apple processes purchases made through the iOS App Store. Spellful receives the transaction and subscription information needed to verify purchases, provide Plus access and process subscription updates. This includes product and transaction identifiers, subscription status, relevant dates and the connection to your Spellful account. Apple handles payment-card information for these purchases.

Google Play processes Android purchases and payment details. Spellful sends Google an account identifier when you start a purchase. Our server uses the purchase token to verify the subscription with Google and stores a fingerprint of that token, your Spellful account ID, subscription status, expiry, verification time and whether the purchase was a test. Google sends updates so we can reflect renewals, refunds and other subscription changes.

## Information used to operate the service

Account sessions and security records can contain your IP address, browser or device information, sign-in times and account identifiers. We use these records to maintain sessions, troubleshoot problems and protect accounts.

We store feature activity needed to operate the service, such as read or delivery states, saved items, notification preferences, moderation history and membership status. Administrators can review service activity and aggregated counts to understand reliability, participation and support needs.

The website and app use local storage and cookies for functions such as authentication, saved preferences and device-held encryption material. Browser controls can clear stored data, but doing so may sign you out or remove access to locally held messaging keys.

## When other services receive information

**Hosting and email delivery.** Spellful uses its hosting and email infrastructure to store account data, serve the app and deliver requested account or service messages. The providers operating that infrastructure process the information necessary for those services.


**Birthplace lookup.** The chart calculator can resolve some cities on your device. When it looks up a city through OpenStreetMap’s Nominatim service, that service receives the search text and network request information.

**Fonts and linked media.** Displaying the interface can load fonts from Google's font services. Images, videos, profile links or other content hosted on an external service can cause your device to contact that service when loaded or opened.

**App stores.** Apple handles App Store billing and Google handles Google Play billing under their respective terms and privacy practices.

An outside service may have its own retention and privacy practices. Review the provider's notice before using a feature or following an external link.

## How we use and share information

We use information to provide and personalize the features you choose, manage accounts and purchases, deliver notifications, answer support requests, maintain the service and handle safety or abuse reports.

We share information with other members according to the feature and audience you select, and with providers needed to operate the relevant service. We may disclose information when required by a lawful request or when necessary to protect the rights and safety of members or the service.

Selecting an optional email category allows Spellful to send messages in that category. You can change email preferences in your account or use the unsubscribe controls provided in applicable emails. Essential account and security messages are handled separately.

## Your choices and account deletion

Use your account controls to edit profile information, adjust visibility, manage contact and notification preferences, block members and report content. Account settings provide a data-export feature. That export covers the categories shown by the export tool; contact us if you need help with other account information.

You can request deletion of your Spellful account from the [account settings on our website](https://spellful.com/account) or in the app. Open the Privacy section and choose Delete Account. If you cannot sign in, [email the privacy team to request account deletion](mailto:legal@spellful.com?subject=Spellful%20account%20deletion). The app explains a 30-day cancellation period. After that period, the account becomes eligible for the scheduled deletion process.

Cancel a Google Play subscription in [Google Play subscriptions](https://play.google.com/store/account/subscriptions). Cancel an App Store subscription in your Apple subscription settings. Deleting your Spellful account and canceling a store subscription are separate actions.

## Security

We use access controls and technical safeguards designed to protect information. Encryption protects specific features as described above; it does not mean that every kind of account or service data is hidden from Spellful. No device or service can guarantee complete security.

## Children

Spellful is not directed to children under 13. If you believe a child has provided information in violation of this notice, contact us so we can investigate. The App Store age rating is determined separately from the app's eligibility rules.

## Changes and contact

We will post revisions to this notice and update its effective date. If a change materially affects how information is handled, we will provide appropriate notice.

For privacy requests, contact legal@spellful.com. For product support, use https://spellful.com/about#support.`;

const components = {
  h1: (props: React.HTMLAttributes<HTMLHeadingElement>) => <h1 className="text-2xl font-bold mt-8 mb-4" {...props} />,
  h2: (props: React.HTMLAttributes<HTMLHeadingElement>) => <h2 id={props.children === 'Your choices and account deletion' ? 'delete-account' : undefined} className="text-xl font-bold mt-8 mb-3" {...props} />,
  h3: (props: React.HTMLAttributes<HTMLHeadingElement>) => <h3 className="text-lg font-bold mt-6 mb-2" {...props} />,
  p: (props: React.HTMLAttributes<HTMLParagraphElement>) => <p className="my-4 leading-relaxed" {...props} />,
  ul: (props: React.HTMLAttributes<HTMLUListElement>) => <ul className="my-4 ml-6 list-disc" {...props} />,
  ol: (props: React.HTMLAttributes<HTMLOListElement>) => <ol className="my-4 ml-6 list-decimal" {...props} />,
  li: (props: React.HTMLAttributes<HTMLLIElement>) => <li className="my-1" {...props} />,
  // Pass inline HTML spans through verbatim so the editable-field and section
  // markup (data-field / data-section / data-hidden / style) survives into the
  // DOM. Inert in the published build; the preview dev-tools decorate them.
  span: (props: React.HTMLAttributes<HTMLSpanElement>) => <span {...props} />,
};

const PAGE_TITLE = 'Privacy Policy';
const META_DESCRIPTION = 'Our privacy policy explains what personal information we collect, how we use it, and your rights.';

export default function PrivacyPage() {
  return (
    <div className="container mx-auto px-4 py-12 max-w-4xl">
      <Helmet>
        <title>{PAGE_TITLE}</title>
        <meta name="description" content={META_DESCRIPTION} />
        <meta name="robots" content="noindex,follow" />
      </Helmet>
      <article className="max-w-none">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{markdown}</ReactMarkdown>
      </article>
    </div>
  );
}
