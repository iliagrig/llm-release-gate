import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { WinterLine } from "@/components/home/winter-line";

export const metadata: Metadata = {
  title: { absolute: "AgentiCI: catch pull requests that make your AI app worse" },
  description: "A GitHub Action that tests your AI app before and after each change and says in the pull request if it got worse.",
};

const TICKETS = [
  {
    reader: "I'm deciding whether to use it",
    stock: "#cfe3ff",
    tilt: "-1.2deg",
    route: [
      { href: "/docs/how-it-works", name: "How it works", about: "One pull request, from push to verdict" },
      { href: "/docs/how-it-decides", name: "How it decides", about: "Noise, and the loss you accept" },
      { href: "/docs/limits", name: "Limits and comparison", about: "What it does not do" },
    ],
  },
  {
    reader: "I'm setting it up",
    stock: "#ffd9a0",
    tilt: "0.7deg",
    route: [
      { href: "/docs/start", name: "Get started", about: "A first verdict in about ten minutes" },
      { href: "/docs/write-tests", name: "Write tests", about: "" },
      { href: "/docs/connect", name: "Connect your app", about: "" },
      { href: "/docs/reference", name: "Reference", about: "" },
    ],
  },
  {
    reader: "I got a verdict on my pull request",
    stock: "#ffcdb5",
    tilt: "-0.6deg",
    route: [
      { href: "/docs/read-a-verdict", name: "Read a verdict", about: "What to do next" },
      { href: "/docs/dashboard", name: "Dashboard", about: "Every case on both sides" },
    ],
  },
];

/** A reader's way through the docs, as a railway ticket: the pages are the stations. */
function Ticket({ reader, stock, tilt, route }: (typeof TICKETS)[number]) {
  return (
    <div className="ticket flex flex-col" style={{ "--stock": stock, "--tilt": tilt } as CSSProperties}>
      <h3 className="px-7 pt-6 pb-5 font-display text-[1.625rem] leading-[1.1] font-extrabold tracking-[-0.02em] text-balance md:min-h-[6.5rem]">{reader}</h3>
      <ol className="grow px-7 pt-6 pb-7">
        {route.map(({ href, name, about }) => (
          <li key={href} className="relative pb-4 pl-8 last:pb-0 not-last:before:absolute not-last:before:top-3 not-last:before:-bottom-3 not-last:before:left-[7px] not-last:before:w-[3px] not-last:before:bg-current">
            <span aria-hidden className="absolute top-[0.35rem] left-0 size-[17px] rounded-full border-[3px] border-current bg-(--stock)" />
            <Link href={href} className="font-bold underline decoration-current/40 decoration-2 underline-offset-4 hover:decoration-current">
              {name}
            </Link>
            {about && <p className="text-base leading-snug">{about}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The site's home page, open to everyone: the railway's story, then where to go. */
export default function Home() {
  return (
    <main className="flex-1">
      <WinterLine />
      <section aria-labelledby="where" className="px-4 pt-20 pb-24 sm:px-6 lg:px-16">
        <h2 id="where" className="font-display text-[1.75rem] leading-tight font-bold tracking-[-0.02em] sm:text-[2.125rem]">
          Where to go
        </h2>
        <div className="mt-10 grid gap-8 md:grid-cols-3 lg:gap-10">
          {TICKETS.map((ticket) => (
            <Ticket key={ticket.reader} {...ticket} />
          ))}
        </div>
        <div aria-hidden className="track -mx-4 mt-20 sm:-mx-6 lg:-mx-16" />
        <p className="mt-8 text-ink-2">
          AgentiCI is open source under the MIT license, on{" "}
          <a href="https://github.com/iliagrig/llm-release-gate" className="underline underline-offset-4">
            GitHub
          </a>{" "}
          as llm-release-gate.
        </p>
      </section>
    </main>
  );
}
