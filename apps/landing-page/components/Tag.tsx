import { twMerge } from "tailwind-merge";
import { HTMLAttributes } from "react";

/** The label above every section heading. */
export default function Tag(props: HTMLAttributes<HTMLDivElement>) {
    const { className, children, ...otherProps } = props;
    return (
        <div
            className={twMerge(
                "inline-flex border border-primary gap-2 font-['DM_Sans'] text-accent-foreground px-3 py-1 rounded-full uppercase items-center",
                className
            )}
            {...otherProps}
        >
            <span aria-hidden="true">&#10038;</span>
            <span>{children}</span>
        </div>
    );
}
