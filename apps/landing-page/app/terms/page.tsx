import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "../_components/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service | CoverPro",
  description: "The terms governing your use of CoverPro.",
};

const sections: LegalSection[] = [
  {
    id: "agreement",
    title: "Your agreement with us",
    content: (
      <p>
        By accessing or using CoverPro, you agree to these Terms. If
        you use the service on behalf of an organization, you confirm that you
        have authority to bind that organization. If you do not agree, do not
        use the service.
      </p>
    ),
  },
  {
    id: "accounts",
    title: "Accounts and eligibility",
    content: (
      <>
        <p>
          You must be legally able to enter into contracts and provide accurate,
          current information. You are responsible for your account activity
          and for keeping your credentials confidential.
        </p>
        <p>
          You may not impersonate another person, create misleading profiles,
          transfer your account without permission, or use the platform after
          suspension.
        </p>
      </>
    ),
  },
  {
    id: "marketplace",
    title: "Marketplace relationships",
    content: (
      <>
        <p>
          CoverPro helps clients, independent professionals, and
          companies discover and communicate with one another. Unless explicitly
          stated otherwise, users contract directly with each other and remain
          responsible for evaluating opportunities, agreeing on scope, and
          performing their obligations.
        </p>
        <p>
          We do not guarantee a user’s identity, work quality, availability,
          suitability, or the accuracy of information they provide.
        </p>
      </>
    ),
  },
  {
    id: "payments",
    title: "Prices, escrow and fees",
    content: (
      <>
        <p>
          Services are booked at the price and with the milestones shown on the
          listing. The client pays the full price upfront into escrow held by
          TradeSafe, an independent escrow provider. CoverPro doesn&apos;t hold the
          money. TradeSafe&apos;s own terms also apply to payments.
        </p>
        <ul>
          <li>
            Money for a milestone is released after the client approves the work.
            If the client doesn&apos;t respond within 7 days of the work being
            submitted, it is approved automatically.
          </li>
          <li>
            CoverPro charges a 10% platform fee, taken from the amount paid to the
            pro or company. TradeSafe&apos;s processing fee also comes off payouts.
          </li>
          <li>
            Either side can open a dispute while a contract is in progress. Money
            stays in escrow while our team looks into it.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "cancellations",
    title: "Cancellations and refund fees",
    content: (
      <>
        <p>
          When a contract is cancelled, money still in escrow is refunded to the
          client. TradeSafe, our escrow partner, charges a fee for each refund.
          The amount depends on how the client paid and is shown before anyone
          cancels or asks to cancel.
        </p>
        <ul>
          <li>
            If the client asks to cancel and the pro or company agrees, the fee
            is taken off the client’s refund.
          </li>
          <li>
            If the pro or company cancels, they cover the fee. It is taken off
            their next bookings, at most 20% of each, and shown before they
            accept one.
          </li>
          <li>
            If there is a dispute, CoverPro decides who covers the fee based on
            what happened. CoverPro covers it when neither side is at fault.
          </li>
        </ul>
        <p>Nothing here limits your rights under South African consumer law.</p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    content: (
      <>
        <p>You agree not to:</p>
        <ul>
          <li>break the law or infringe another person’s rights;</li>
          <li>post fraudulent, deceptive, discriminatory, or harmful content;</li>
          <li>scrape, overload, disrupt, or bypass platform security;</li>
          <li>introduce malware or attempt unauthorized access;</li>
          <li>manipulate ratings, reviews, search results, or account activity.</li>
        </ul>
      </>
    ),
  },
  {
    id: "content",
    title: "Your content",
    content: (
      <>
        <p>
          You retain ownership of content you submit. You grant us a
          non-exclusive, worldwide license to host, display, reproduce, and
          adapt that content only as needed to operate, promote, secure, and
          improve the service.
        </p>
        <p>
          You confirm that you have the rights needed to submit your content and
          that it does not violate these Terms.
        </p>
      </>
    ),
  },
  {
    id: "service-changes",
    title: "Service changes and termination",
    content: (
      <p>
        We may add, change, suspend, or discontinue features. We may restrict or
        terminate access when we reasonably believe an account violates these
        Terms, creates risk, or harms users or the platform. You may stop using
        the service at any time.
      </p>
    ),
  },
  {
    id: "disclaimers",
    title: "Disclaimers and liability",
    content: (
      <>
        <p>
          The service is provided “as is” and “as available” to the extent
          permitted by law. We disclaim implied warranties, including
          merchantability, fitness for a particular purpose, and
          non-infringement.
        </p>
        <p>
          To the extent permitted by law, CoverPro will not be liable
          for indirect, incidental, special, consequential, or punitive damages,
          or for lost profits, data, opportunities, or goodwill.
        </p>
      </>
    ),
  },
  {
    id: "changes-contact",
    title: "Changes and contact",
    content: (
      <>
        <p>
          We may update these Terms. Material changes will be communicated
          through the service or another appropriate channel. Continued use
          after an update means you accept the revised Terms.
        </p>
        <p>
          Questions can be sent to{" "}
          <a href="mailto:legal@coverpro.co.za">
            legal@coverpro.co.za
          </a>
          .
        </p>
      </>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Terms of service"
      title="Clear expectations make better work possible."
      introduction="These Terms explain the rules for using CoverPro and the responsibilities shared by clients, pros, companies, and our platform."
      updated="December 27, 2026"
      sections={sections}
    />
  );
}
