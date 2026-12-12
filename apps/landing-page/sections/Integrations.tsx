import {
    Brush,
    Camera,
    Code,
    Dumbbell,
    GraduationCap,
    HardHat,
    Mic,
    PartyPopper,
    PenTool,
    Scissors,
    Wrench,
    Zap,
} from "lucide-react";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import Tag from "@/components/Tag";
import IntegrationColumn from "@/components/IntegrationsColumn";

const inter = Inter({
    subsets: ["latin"],
    display: "swap",
    axes: ["opsz"],
});

// Every profession here belongs to a category in lib/service-categories.ts.
const integrations: { name: string; icon: ReactNode; description: string }[] = [
    {
        name: "Hairdressers",
        icon: <Scissors />,
        description: "Cuts, braids, colour and styling for any occasion.",
    },
    {
        name: "Plumbers",
        icon: <Wrench />,
        description: "Leaks, geysers, installations and repairs.",
    },
    {
        name: "Singers",
        icon: <Mic />,
        description: "Live music for weddings, parties and events.",
    },
    {
        name: "Builders",
        icon: <HardHat />,
        description: "Extensions, renovations and new builds.",
    },
    {
        name: "Web Developers",
        icon: <Code />,
        description: "Websites, apps and online stores.",
    },
    {
        name: "Photographers",
        icon: <Camera />,
        description: "Weddings, events, portraits and products.",
    },
    {
        name: "Makeup Artists",
        icon: <Brush />,
        description: "Bridal, editorial and event looks.",
    },
    {
        name: "Electricians",
        icon: <Zap />,
        description: "Wiring, installations, repairs and compliance.",
    },
    {
        name: "Tattoo Artists",
        icon: <PenTool />,
        description: "Custom pieces and cover-ups.",
    },
    {
        name: "Event Planners",
        icon: <PartyPopper />,
        description: "Your day planned from start to finish.",
    },
    {
        name: "Personal Trainers",
        icon: <Dumbbell />,
        description: "Fitness plans and one-on-one sessions.",
    },
    {
        name: "Tutors",
        icon: <GraduationCap />,
        description: "School subjects and exam preparation.",
    },
];

export type IntegrationsType = typeof integrations;

export default function Integrations() {
    return (
        <section
            className={`${inter.className} antialiased text-foreground py-24 overflow-hidden`}
        >
            <div className="mx-auto w-full px-4 min-[375px]:max-w-[375px] min-[768px]:max-w-[768px] min-[768px]:px-8 min-[1200px]:max-w-[1200px] min-[1200px]:px-16">
                <div className="grid min-[1200px]:grid-cols-2 items-center min-[1200px]:gap-16">
                    <div>
                        <Tag>Services</Tag>
                        <h2 className="text-6xl font-medium mt-6">
                            A pro for{" "}
                            <span className="text-primary">every job</span>
                        </h2>

                        <p className="text-muted-foreground mt-4 text-lg">
                            Hairdressers, plumbers, singers, builders, web
                            developers and more. Find a verified pro, book at a
                            fixed price and pay safely through escrow.
                        </p>
                    </div>
                    <div className="h-[400px] min-[1200px]:h-[800px] mt-8 min-[1200px]:mt-0 overflow-hidden grid min-[768px]:grid-cols-2 gap-4 [mask-image:linear-gradient(to_bottom,transparent,black_10%,black_90%,transparent)]">
                        <IntegrationColumn integrations={integrations} />
                        <IntegrationColumn
                            integrations={integrations.slice().reverse()}
                            reverse
                            className="hidden min-[768px]:flex"
                        />
                    </div>
                </div>
            </div>
        </section>
    );
}
