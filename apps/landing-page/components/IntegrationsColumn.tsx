"use client";

import { type IntegrationsType } from "@/sections/Integrations";
import { twMerge } from "tailwind-merge";
import { motion } from "framer-motion";
import { Fragment } from "react";

export default function IntegrationColumn(props: {
    integrations: IntegrationsType;
    className?: string;
    reverse?: boolean;
}) {
    const { integrations, className, reverse } = props;
    return (
        <motion.div
            initial={{ y: reverse ? "-50%" : 0 }}
            animate={{ y: reverse ? 0 : "-50%" }}
            // 10 seconds a card keeps the speed the same however long the list is.
            transition={{
                duration: integrations.length * 10,
                repeat: Infinity,
                ease: "linear",
            }}
            className={twMerge("flex flex-col gap-4 pb-4", className)}
        >
            {/* The list is rendered twice so the -50% loop is seamless */}
            {Array.from({ length: 2 }).map((_, i) => (
                <Fragment key={i}>
                    {integrations.map((integration) => (
                        <div
                            key={integration.name}
                            className="border border-foreground/10 rounded-3xl p-6"
                        >
                            <div className="flex justify-center">
                                <span
                                    aria-hidden="true"
                                    className="flex size-24 items-center justify-center rounded-3xl bg-accent text-primary [&>svg]:size-11 [&>svg]:stroke-[1.75]"
                                >
                                    {integration.icon}
                                </span>
                            </div>
                            <h3 className="text-2xl text-center mt-6">
                                {integration.name}
                            </h3>
                            <p className="text-center text-muted-foreground mt-2">
                                {integration.description}
                            </p>
                        </div>
                    ))}
                </Fragment>
            ))}
        </motion.div>
    );
}
