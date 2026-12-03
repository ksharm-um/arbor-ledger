"use client";

import { ArrowRight, Puzzle } from "lucide-react";
import { Card, EmptyState, LinkButton } from "@/components/ui";
import { BotAvatar, resolveBot } from "@/components/domain";
import { BOT_ORDER } from "@/lib/bots";
import type { Skill } from "@/lib/types";

/** "vf26cbbe" -> "f26cbbe": the API puts a "v" in front of the short hash, which runs into it and reads as a word. */
function versionText(version: string): string {
  return version.trim().replace(/^v(?=[0-9a-z])/i, "");
}

/**
 * The skill's own name, or null when it only repeats the bot beside it ("Chief of Staff playbook" next to the
 * Chief of Staff bot): then the bot name is the row's title and the description says what the skill does.
 */
function ownName(skill: Skill, botName: string | null): string | null {
  const name = skill.name.trim();
  botName = botName?.replace(/ Bot$/, "") ?? null;
  if (!botName || !name.toLowerCase().startsWith(botName.trim().toLowerCase())) return name || null;
  const rest = name.slice(botName.trim().length).trim();
  return rest === "" || /^(?:Bot\s+)?(?:playbook|skills?)$/i.test(rest) ? null : name;
}

/** The versioned playbooks each bot retrieves, as a roster: the bot, what it knows how to do, the tools it may use. */
export function SkillsTab({ skills }: { skills: Skill[] }) {
  if (skills.length === 0) {
    return (
      <EmptyState
        icon={<Puzzle />}
        title="No skills are published"
        description="A skill is a versioned playbook a bot retrieves before it works a task."
      />
    );
  }

  const ordered = [...skills].sort(
    (a, b) => BOT_ORDER.indexOf(a.bot) - BOT_ORDER.indexOf(b.bot) || a.name.localeCompare(b.name),
  );

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-[0.8125rem] leading-5 text-ink-3">
        Skills are versioned with the bot templates. Publishing a rule changes what a bot retrieves; it never changes the model or
        widens the tools a skill may use.
      </p>
      <Card padded={false} className="@container">
        <ul className="divide-y divide-line">
          {ordered.map((skill) => {
            const bot = resolveBot(skill.bot);
            const name = ownName(skill, bot ? bot.name : null);
            return (
              <li
                key={skill.id}
                className="grid grid-cols-1 gap-x-8 gap-y-3 px-4 py-4 sm:px-5 @3xl:grid-cols-[13rem_minmax(0,1fr)_auto] @3xl:items-start"
              >
                <div className="flex min-w-0 items-center gap-3 @3xl:items-start">
                  {/* the name follows in text, so the tile is not read out twice */}
                  <span aria-hidden="true" className="flex shrink-0">
                    <BotAvatar bot={skill.bot} size="md" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium leading-5 text-ink">{bot ? bot.name : skill.bot}</p>
                    {bot ? <p className="truncate text-xs leading-5 text-ink-3">{bot.role}</p> : null}
                  </div>
                </div>

                <div className="min-w-0">
                  {name ? <p className="mb-1 text-sm font-medium leading-5 text-ink">{name}</p> : null}
                  <p className="max-w-3xl text-sm leading-5 text-ink-2">{skill.description}</p>
                  <p className="mt-1 text-xs leading-5 text-ink-3">
                    Version <span className="font-mono tracking-[-0.01em]">{versionText(skill.version)}</span>
                  </p>
                  <div className="mt-3">
                    <p className="ui-label">
                      Tools <span className="tabular-nums">({skill.tools.length})</span>
                    </p>
                    {skill.tools.length === 0 ? (
                      <p className="mt-1 text-xs leading-5 text-ink-3">This skill calls no tools.</p>
                    ) : (
                      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5">
                        {skill.tools.map((tool) => (
                          <li key={tool} className="font-mono text-xs leading-5 tracking-[-0.01em] text-ink-2">
                            {tool}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div>
                  <LinkButton
                    href={`/employee/workforce#${skill.bot}`}
                    variant="ghost"
                    size="sm"
                    iconRight={<ArrowRight />}
                    className="-ml-2.5 @3xl:-mr-2.5 @3xl:ml-0"
                  >
                    Inspect bot
                  </LinkButton>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
