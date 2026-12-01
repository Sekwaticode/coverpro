import ArrowLink from "./arrow-link";

export default function HeroSection() {
  return (
    <section className="mx-auto flex max-w-6xl flex-col items-center px-5 pt-16 pb-20 text-center sm:px-8 sm:pt-24 lg:pt-28">
      <h1
        className="leading-[1.05] font-semibold tracking-tight text-foreground"
        style={{ fontSize: "clamp(2.75rem, 7.5vw, 6rem)" }}
      >
        Hire trusted pros,
        <br />
        pay when it&apos;s{" "}
        <span className="font-(family-name:--font-Fraunces) font-normal text-primary italic">
          done right
        </span>
      </h1>

      <p className="mt-7 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
        CoverPro connects you with verified freelancers and service pros across
        South Africa — web developers, designers, content creators,
        photographers, event specialists, makeup and tattoo artists, and more —
        and TradeSafe holds your money in escrow until you sign the work off.
      </p>

      <div className="mt-10 flex flex-col items-center gap-8 sm:flex-row sm:gap-10">
        <ArrowLink href="/signup" size="lg">
          Get started
        </ArrowLink>

      </div>
    </section>
  );
}
