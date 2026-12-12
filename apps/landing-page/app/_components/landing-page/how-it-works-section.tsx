import {
  BriefcaseBusiness,
  Building2,
  type LucideIcon,
  UserRound,
} from "lucide-react";

import ArrowLink from "@/components/ui/hero-01-utils/arrow-link";
import { HowItWorksSteps, type HowItWorksStep } from "@/components/ui/how-it-works";
import {
  BriefcaseIcon,
  ChatBubbleIcon,
  CheckIcon,
  ListIcon,
  LockIcon,
  SearchIcon,
  UserGroupIcon,
  WalletIcon,
} from "@/components/ui/step-icons";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { SectionHeading } from "./section-heading";

const iconClass = "h-6 w-6";

type Audience = {
  value: string;
  label: string;
  icon: LucideIcon;
  cta: { label: string; href: string };
  steps: [HowItWorksStep, HowItWorksStep, HowItWorksStep];
};

const audiences: Audience[] = [
  {
    value: "pros",
    label: "For pros",
    icon: BriefcaseBusiness,
    cta: { label: "Join as a pro", href: "/signup?role=freelancer" },
    steps: [
      {
        icon: <ListIcon className={iconClass} />,
        title: "List your service",
        description: "Verify your identity, then publish what you do at a price you set.",
        benefits: [
          "Fixed prices, so no bidding for work",
          "Split the job into milestones",
          "Get milestone suggestions as you write",
        ],
      },
      {
        icon: <ChatBubbleIcon className={iconClass} />,
        title: "Accept a request",
        description: "Clients send you a note and a preferred start date. You choose which jobs to take.",
        benefits: [
          "Accept or decline every request",
          "Chat opens as soon as you accept",
          "Agree on the details before work starts",
        ],
      },
      {
        icon: <WalletIcon className={iconClass} />,
        title: "Do the work, get paid",
        description: "The client pays the full price into escrow before you start. You're paid as milestones are approved.",
        benefits: [
          "See that the money is secured first",
          "No reply in 7 days? It's approved automatically",
          "A 10% CoverPro fee and TradeSafe's processing fee come off your payouts",
        ],
      },
    ],
  },
  {
    value: "clients",
    label: "For clients",
    icon: UserRound,
    cta: { label: "Browse services", href: "/talents" },
    steps: [
      {
        icon: <SearchIcon className={iconClass} />,
        title: "Choose a service",
        description: "Browse fixed-price services from verified pros and agencies, and compare their work.",
        benefits: [
          "See the full price upfront",
          "Check milestones and timelines",
          "Read reviews and view past work",
        ],
      },
      {
        icon: <LockIcon className={iconClass} />,
        title: "Request it, then pay into escrow",
        description: "Say what you need and when. Once the pro accepts, you chat, then pay TradeSafe, our escrow partner.",
        benefits: [
          "Pay nothing until the pro accepts",
          "Agree on the details in chat first",
          "Your payment is held, not handed over",
        ],
      },
      {
        icon: <CheckIcon className={iconClass} />,
        title: "Approve the work",
        description: "Review each milestone when it's submitted. Approving it releases that payment to the pro.",
        benefits: [
          "Request changes if it isn't right",
          "Open a dispute if you can't agree",
          "You have 7 days to respond before it's approved automatically",
        ],
      },
    ],
  },
  {
    value: "agencies",
    label: "For agencies",
    icon: Building2,
    cta: { label: "Set up your agency", href: "/signup?role=freelancer" },
    steps: [
      {
        icon: <BriefcaseIcon className={iconClass} />,
        title: "Create your company",
        description: "Sign up as a pro, then create your company from your dashboard.",
        benefits: [
          "A public profile for your company",
          "Show off your portfolio",
          "Verify the owner's identity to publish services",
        ],
      },
      {
        icon: <UserGroupIcon className={iconClass} />,
        title: "Bring in your team",
        description: "Invite people by email and choose what each of them can do on the company account.",
        benefits: [
          "Members keep their personal accounts",
          "Set a role for each person",
          "Plan work on a shared board and calendar",
        ],
      },
      {
        icon: <WalletIcon className={iconClass} />,
        title: "Take on work, get paid",
        description: "Publish services as a company and accept the requests you want. Clients pay into escrow before you start.",
        benefits: [
          "Bookings, contracts and earnings in one place",
          "Paid as each milestone is approved",
          "A 10% CoverPro fee and TradeSafe's processing fee come off your payouts",
        ],
      },
    ],
  },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="scroll-mt-16 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <SectionHeading
          align="center"
          eyebrow="How it works"
          title={
            <>
              Every rand protected,{" "}
              <span className="text-primary">from deposit to delivery.</span>
            </>
          }
          description="TradeSafe, our escrow partner, holds the payment until the work is approved."
        />

        <Tabs defaultValue={audiences[0].value} className="mt-10">
          <div className="flex justify-center">
            <TabsList aria-label="How it works for" className="w-full sm:w-auto">
              {audiences.map(({ value, label, icon: Icon }) => (
                <TabsTrigger key={value} value={value} className="flex-1 px-2 sm:flex-none sm:px-5">
                  <Icon aria-hidden="true" className="hidden h-4 w-4 sm:block" />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {audiences.map(({ value, steps, cta }) => (
            // Kept mounted so every tab's text is in the page for search engines.
            <TabsContent
              key={value}
              value={value}
              forceMount
              className="mt-10 data-[state=inactive]:hidden"
            >
              <HowItWorksSteps steps={steps} />
              <div className="mt-10 flex justify-center">
                <ArrowLink href={cta.href} size="lg">
                  {cta.label}
                </ArrowLink>
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </section>
  );
}
