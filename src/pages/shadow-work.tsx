import { ResourceFeedShare } from '@/components/ResourceFeedShare';
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import shadowWorkWordmark from "@/assets/shadow-work-wordmark.png";
import { Helmet } from "@dr.pogodin/react-helmet";
import {
  BookOpen,
  ChevronDown,
  LockKeyhole,
  Pause,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/auth/auth-client";
import {
  shadowLibraryPath,
  shadowPractices,
  type ShadowPractice,
} from "@/lib/shadow-work";
import { useJsonLdSiteUrl } from "@/lib/json-ld-site-url-context";
import "./shadow-work.css";

const signIn = "/login?redirect=%2Fshadow-work";
const stages = ["Notice", "Look closer", "Try something small"];

function Guide() {
  return (
    <details className="sw-guide">
      <summary>
        <BookOpen size={18} /> A short guide to shadow work{" "}
        <ChevronDown size={16} />
      </summary>
      <div>
        <h2>What is the shadow?</h2>
        <p>
          Carl Jung used “shadow” for parts of ourselves we have trouble
          recognizing. A shadow can hold envy or anger. It can also hold
          tenderness, ambition, or a gift you learned to downplay.
        </p>
        <h2>Why pay attention?</h2>
        <p>
          Imagine brushing off praise for your art, then wishing someone would
          take it seriously. Listening to both sides gives you a choice. Next
          time, you might try saying “thank you” and letting it stand.
        </p>
        <h2>Where do I start?</h2>
        <p>
          Choose an ordinary moment you feel comfortable visiting. A few words
          are enough. You can keep a question unanswered or pause whenever you
          like. If something painful surfaces, you can close the practice and
          reach out to someone you trust or a mental health professional.
        </p>
        <a
          href="https://health.clevelandclinic.org/shadow-work"
          target="_blank"
          rel="noreferrer"
        >
          Read more at Cleveland Clinic
        </a>
      </div>
    </details>
  );
}

function GuidedReflection({
  practice,
  memberId,
  onClose,
}: {
  practice: ShadowPractice;
  memberId?: string;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState(["", "", ""]);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [showStarter, setShowStarter] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const requestId = useRef("");
  const inFlight = useRef(false);
  const review = step === practice.questions.length;
  const included = practice.questions.flatMap((question, i) =>
    answers[i].trim() ? [{ question, answer: answers[i].trim() }] : [],
  );

  useEffect(() => {
    heading.current?.focus();
  }, [step, done, paused]);

  function move(to: number) {
    setStep(to);
    setShowStarter(false);
    setError("");
  }

  async function save() {
    if (!memberId || !included.length || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError("");
    try {
      requestId.current ||= crypto.randomUUID();
      const response = await fetch("/api/grimoire", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "shadow-work",
          title: practice.title,
          content: included
            .map(({ question, answer }) => question + "\n" + answer)
            .join("\n\n"),
          requestId: requestId.current,
          authorId: memberId,
        }),
      });
      if (response.status === 401 || response.status === 403)
        throw Error(
          "Your session changed. Sign in to the same account in another tab, then try again.",
        );
      if (response.status === 409) {
        setError(
          "An earlier version of this reflection was saved. Open your reflections below to edit that entry.",
        );
        return;
      }
      if (!response.ok || !(await response.json()).id) throw Error();
      setSaved(true);
      setDone(true);
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message.startsWith("Your session")
          ? cause.message
          : "We couldn’t confirm the save. Your words are still here. Try saving again.",
      );
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="sw-practice" aria-label={practice.title}>
      <div className="sw-topline">
        <span>{practice.invitation}</span>
        {!paused && !done && (
          <button
            type="button"
            disabled={saving}
            onClick={() => setPaused(true)}
          >
            <Pause size={15} /> Pause
          </button>
        )}
      </div>
      {done ? (
        <>
          <h2 ref={heading} tabIndex={-1}>
            {saved ? "Reflection saved" : "A moment to close"}
          </h2>
          <p>
            {saved
              ? "Your words are in your private Grimoire. When you return, ask yourself what felt different the next time this came up."
              : "Look around and name one familiar thing. What would feel good to do with the next few minutes?"}
          </p>
          <div className="sw-actions">
            {saved && <Link to={shadowLibraryPath}>Read my reflections</Link>}
            <Button variant="outline" onClick={onClose}>
              Choose another practice
            </Button>
          </div>
        </>
      ) : paused ? (
        <>
          <h2 ref={heading} tabIndex={-1}>
            Take a moment
          </h2>
          <p>
            Let your eyes rest on something familiar. Notice where the chair or
            floor supports you. You can stay here as long as you like.
          </p>
          <div className="sw-actions">
            <Button onClick={() => setPaused(false)}>
              Return to reflection
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setPaused(false);
                move(3);
              }}
            >
              Wrap up now
            </Button>
          </div>
        </>
      ) : review ? (
        <>
          <h2 ref={heading} tabIndex={-1}>
            {included.length ? "What you’re taking with you" : "Before you go"}
          </h2>
          {included.length ? (
            <>
              <p>
                Keep the words you want to revisit. Only the answers below will
                go into your Grimoire.
              </p>
              <dl className="sw-review">
                {included.map(({ question, answer }) => (
                  <div key={question}>
                    <dt>{question}</dt>
                    <dd>{answer}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p>
              What would you like to remember from this moment? You can keep it
              to yourself.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="sw-actions">
            {included.length > 0 && (
              <Button disabled={saving} onClick={() => void save()}>
                <LockKeyhole size={16} />
                {saving ? "Saving…" : "Save to my Grimoire"}
              </Button>
            )}
            <Button
              variant={included.length ? "outline" : "default"}
              disabled={saving}
              onClick={() => {
                setAnswers(["", "", ""]);
                setDone(true);
              }}
            >
              {included.length ? "Finish without saving" : "Finish reflection"}
            </Button>
            <button
              className="sw-link"
              disabled={saving}
              onClick={() => move(0)}
            >
              Revisit questions
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="sw-stage">
            {step + 1} of 3 · {stages[step]}
          </p>
          <h2 ref={heading} tabIndex={-1} id="shadow-question">
            {practice.questions[step]}
          </h2>
          {step === 0 && (
            <p className="sw-example">
              For example,{" "}
              {practice.example[0].toLowerCase() + practice.example.slice(1)}
            </p>
          )}
          {memberId && (
            <textarea
              aria-labelledby="shadow-question"
              aria-describedby="shadow-save-note"
              value={answers[step]}
              rows={4}
              maxLength={2400}
              placeholder="Write a few words, if you like…"
              onChange={(event) => {
                const value = event.target.value;
                setAnswers((previous) =>
                  previous.map((answer, i) => (i === step ? value : answer)),
                );
              }}
            />
          )}
          <button
            className="sw-link"
            aria-expanded={showStarter}
            onClick={() => setShowStarter(!showStarter)}
          >
            Give me a starting line
          </button>
          {showStarter && (
            <p className="sw-starter">“{practice.starters[step]}”</p>
          )}
          <div className="sw-actions">
            <Button onClick={() => move(step + 1)}>
              {step === 2 ? "Wrap up" : "Next question"}
            </Button>
            {step > 0 && (
              <Button variant="outline" onClick={() => move(step - 1)}>
                Back
              </Button>
            )}
          </div>
          <p className="sw-note" id="shadow-save-note">
            {memberId ? (
              "Every question is optional. Your words stay on this page until you choose to save."
            ) : (
              <>
                Reflect quietly or on paper.{" "}
                <Link to={signIn}>Sign in to write in your Grimoire.</Link>
              </>
            )}
          </p>
        </>
      )}
    </section>
  );
}

function PracticePicker({ memberId }: { memberId?: string }) {
  const [practice, setPractice] = useState<ShadowPractice | null>(null);
  const picker = useRef<HTMLHeadingElement>(null);
  const returning = useRef(false);
  useEffect(() => {
    if (!practice && returning.current) picker.current?.focus();
  }, [practice]);
  if (practice)
    return (
      <GuidedReflection
        practice={practice}
        memberId={memberId}
        onClose={() => {
          returning.current = true;
          setPractice(null);
        }}
      />
    );
  return (
    <section className="sw-choices">
      <h2 ref={picker} tabIndex={-1}>
        What’s on your mind?
      </h2>
      <p>
        Pick a moment that feels familiar. Each practice has three optional
        questions.
      </p>
      <div className="sw-grid">
        {shadowPractices.map((item) => (
          <button key={item.title} onClick={() => setPractice(item)}>
            <span>{item.invitation}</span>
            <strong>{item.title}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function ShadowWorkPage() {
  const { user, isPending, sessionCheckFailed, refetch } = useSession();
  const base = useJsonLdSiteUrl();
  return (
    <main className="sw-page">
      <Helmet>
        <title>Shadow Work | Spellful</title>
        <meta
          name="description"
          content="Learn about shadow work and explore six guided reflection practices for boundaries, self-compassion, and growth. Save your reflections to your private Grimoire."
        />
        {base && <link rel="canonical" href={base + "/shadow-work"} />}
      </Helmet>
      <header className="sw-hero">
        <h1>
          <img
            src={shadowWorkWordmark}
            alt="Shadow Work"
            width={960}
            height={320}
            className="sw-wordmark"
          />
        </h1>
        <p>
          Get curious about the parts of yourself you tend to tuck away. Start
          with one small moment from your day.
        </p>
        <ResourceFeedShare path="/shadow-work" title="Shadow Work guide" />
      </header>
      <Guide />
      {isPending && !user ? (
        <p role="status">Opening your practice…</p>
      ) : sessionCheckFailed ? (
        <p role="alert">
          We couldn’t check your session.{" "}
          <button className="sw-link" onClick={() => void refetch()}>
            Try again
          </button>
        </p>
      ) : (
        <PracticePicker key={user?.id ?? "guest"} memberId={user?.id} />
      )}
      {user && (
        <nav className="sw-related" aria-label="My reflections">
          <Link to={shadowLibraryPath}>
            <LockKeyhole size={16} />
            My shadow work reflections
          </Link>
        </nav>
      )}
    </main>
  );
}
