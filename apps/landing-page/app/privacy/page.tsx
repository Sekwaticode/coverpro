import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "../_components/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy | CoverPro",
  description:
    "Learn how CoverPro collects, uses, and protects your information.",
};

const sections: LegalSection[] = [
  {
    id: "information-we-collect",
    title: "Information we collect",
    content: (
      <>
        <p>
          We collect information you provide when you create an account,
          complete a profile, publish or book a service, communicate with other
          users, or contact support.
        </p>
        <ul>
          <li>
            <strong>Account information:</strong> name, email address, country,
            sign-in details, and account type. Passwords are handled by our
            sign-in provider; we never see them.
          </li>
          <li>
            <strong>Profile and marketplace information:</strong> skills,
            experience, portfolio details, company information, services, bookings,
            reviews, and project history.
          </li>
          <li>
            <strong>Messages and files:</strong> chats with other users, files
            you send, submitted work, and dispute statements.
          </li>
          <li>
            <strong>Identity checks (pros and company owners):</strong> with your
            consent, your document details and a selfie are sent to VerifyNow,
            which checks them, for South African IDs with Home Affairs. We keep
            the result and a scrambled code that shows if the same document is
            used on another account. We don&apos;t keep the ID number or the
            images.
          </li>
          <li>
            <strong>Payments and payouts:</strong> payments are made on
            TradeSafe&apos;s pages, so we never receive card numbers. Bank details
            for payouts are passed on to TradeSafe and stored there. We keep
            records of amounts, dates and payment status.
          </li>
          <li>
            <strong>Technical information:</strong> browser, device, IP address,
            pages viewed, and basic usage events needed to operate and secure
            the service.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "how-we-use-information",
    title: "How we use information",
    content: (
      <>
        <p>
          We use information to provide and improve CoverPro, connect
          clients with pros and companies, personalize search results, process
          account requests, prevent misuse, and communicate important service
          updates.
        </p>
        <p>
          If a dispute is opened on a contract, our team reviews that
          contract&apos;s bookings, payments, submitted work, files and chat
          messages so we can help resolve it. Statements and files added to a
          dispute are shared with the other side.
        </p>
        <p>
          We may also use aggregated or de-identified information to understand
          marketplace trends and improve product performance.
        </p>
      </>
    ),
  },
  {
    id: "sharing",
    title: "When information is shared",
    content: (
      <>
        <p>
          Public profile information and marketplace activity are visible to
          other users as described in the product. We share only what is needed with
          the providers that help us run CoverPro:
        </p>
        <ul>
          <li>TradeSafe: escrow payments, refunds and payouts;</li>
          <li>VerifyNow: identity checks;</li>
          <li>Clerk: accounts and sign-in;</li>
          <li>Railway and Neon: hosting and the database;</li>
          <li>ImageKit: images and files;</li>
          <li>Resend: email;</li>
          <li>Daily: video calls;</li>
          <li>One Minute Logs: technical logs;</li>
          <li>
            Anthropic: milestone suggestions, using only the service details a pro
            types in when they ask for one.
          </li>
        </ul>
        <p>
          We may also disclose information when required by law, to protect
          users or the platform, or as part of a merger, financing, acquisition,
          or sale of assets. We do not sell personal information.
        </p>
      </>
    ),
  },
  {
    id: "retention-security",
    title: "Retention and security",
    content: (
      <>
        <p>
          We retain information for as long as needed to provide the service,
          satisfy legal obligations, resolve disputes, and enforce agreements.
          Retention periods vary according to the type of information and why
          it was collected.
        </p>
        <p>
          When you delete your account, we remove your profile, listings,
          notifications, identity check results and sign-in. Records of contracts,
          payments, reviews and messages stay, because the other side and the law
          may need them.
        </p>
        <p>
          We use reasonable administrative, technical, and organizational
          safeguards. No online system is completely secure, so we cannot
          guarantee absolute security.
        </p>
      </>
    ),
  },
  {
    id: "choices-rights",
    title: "Your choices and rights",
    content: (
      <>
        <p>
          You can update your profile and delete your account in your settings.
          Company owners can write to us to close their company first.
        </p>
        <p>
          Under South Africa&apos;s Protection of Personal Information Act (POPIA)
          you may ask what we hold about you, have it corrected or deleted, object
          to its use, and withdraw consent. You may also complain to the{" "}
          <a href="https://inforegulator.org.za">Information Regulator</a>. People
          elsewhere may have similar rights under their own laws.
        </p>
        <p>
          To make a privacy request, email{" "}
          <a href="mailto:privacy@coverpro.co.za">
            privacy@coverpro.co.za
          </a>
          .
        </p>
      </>
    ),
  },
  {
    id: "international",
    title: "International data",
    content: (
      <p>
        Some of our providers store or process information outside South Africa,
        including in the European Union and the United States. Where required, we
        use appropriate safeguards for international transfers.
      </p>
    ),
  },
  {
    id: "changes-contact",
    title: "Changes and contact",
    content: (
      <>
        <p>
          We may update this policy as the platform evolves. If a change is
          material, we will provide notice through the service or another
          appropriate channel.
        </p>
        <p>
          Questions can be sent to{" "}
          <a href="mailto:privacy@coverpro.co.za">
            privacy@coverpro.co.za
          </a>
          .
        </p>
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Your information"
      title="Privacy should feel straightforward."
      introduction="This policy explains what information CoverPro collects, why we use it, when it may be shared, and the choices available to you."
      updated="December 27, 2026"
      sections={sections}
    />
  );
}
