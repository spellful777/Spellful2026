import { ResourceFeedShare } from '@/components/ResourceFeedShare';
import { CovenConversation } from '@/components/CovenConversation';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, CheckCircle, ChevronDown, ChevronUp, Clock, ExternalLink } from 'lucide-react';
import { authClient } from '@/lib/auth/auth-client';
import { getTopic, getLesson } from '@/lib/academy-data';
import { searchSummary } from '@/lib/search-summary';
import { PlusLink, PlusNote } from '@/components/PlusNote';
import { useAcademy } from '@/hooks/useAcademy';

export default function AcademyLessonPage() {
  const { topicSlug, lessonSlug } = useParams<{ topicSlug: string; lessonSlug: string }>();
  return <LessonReader key={topicSlug + '/' + lessonSlug} topicSlug={topicSlug} lessonSlug={lessonSlug} />;
}

type Topic = NonNullable<ReturnType<typeof getTopic>>;
type Lesson = NonNullable<ReturnType<typeof getLesson>>;

/** The opening of a lesson, open to everyone. Applying it, the example and the quiz need a free account. */
function LessonPreview({ topic, lesson }: { topic: Topic; lesson: Lesson }) {
  const redirect = '?redirect=' + encodeURIComponent('/learn/' + topic.slug + '/' + lesson.slug);
  const url = 'https://spellful.com/learn/' + topic.slug + '/' + lesson.slug;
  const title = lesson.title + ' | Spellful Academy';
  const description = searchSummary(lesson.introduction);
  const others = topic.lessons.filter(other => other.slug !== lesson.slug);
  const jsonLd = { '@context': 'https://schema.org', '@type': 'LearningResource', name: lesson.title, description, url,
    educationalLevel: lesson.level, isPartOf: { '@type': 'Course', name: topic.title, url: 'https://spellful.com/learn/' + topic.slug } };
  return <main className="mx-auto max-w-2xl px-4 py-6">
    <Helmet>
      <title>{title}</title><meta name="description" content={description} />
      <meta property="og:title" content={title} /><meta property="og:description" content={description} />
      <meta property="og:type" content="article" /><meta property="og:url" content={url} />
      <script type="application/ld+json">{JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
    </Helmet>
    <Link to={'/learn/' + topic.slug} className="inline-flex min-h-11 items-center text-sm text-primary underline">{topic.title} syllabus</Link>
    <p className="mt-2 text-sm text-primary">{lesson.level} · {lesson.durationMinutes} minutes</p>
    <h1 className="my-2 font-serif text-4xl">{lesson.title}</h1><p>{lesson.subtitle}</p>
    <h2 className="mt-6 font-heading text-2xl">Introduction</h2>
    <p className="mt-2 leading-relaxed text-muted-foreground">{lesson.introduction}</p>
    <h2 className="mt-6 font-heading text-2xl">History &amp; origins</h2>
    <p className="mt-2 leading-relaxed text-muted-foreground">{lesson.history}</p>
    {lesson.vocabulary.length > 0 && <>
      <h2 className="mt-6 font-heading text-2xl">Words to know</h2>
      <dl className="mt-2 space-y-3">{lesson.vocabulary.map(word => <div key={word.term}>
        <dt className="font-semibold">{word.term}</dt><dd className="text-muted-foreground">{word.definition}</dd>
      </div>)}</dl>
    </>}
    <section aria-label="Continue this lesson" className="mt-8 rounded-2xl border border-primary/30 bg-card p-5">
      <h2 className="font-heading text-2xl">Keep going</h2>
      <p className="mt-1 text-muted-foreground">Use a free account to finish this lesson, try the quiz, and keep your progress.</p>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Link className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-primary-foreground" to={'/signup' + redirect}>Create free account</Link>
        <Link className="inline-flex min-h-11 items-center text-primary underline" to={'/login' + redirect}>Sign in</Link>
      </div>
    </section>
    {others.length > 0 && <nav aria-label="More lessons in this topic" className="mt-8">
      <h2 className="font-heading text-2xl">More in {topic.title}</h2>
      <ul>{others.map(other => <li key={other.slug}><Link className="inline-flex min-h-11 items-center text-primary underline underline-offset-4" to={'/learn/' + topic.slug + '/' + other.slug}>{other.title}</Link></li>)}</ul>
    </nav>}
  </main>;
}

function LessonReader({topicSlug, lessonSlug}: {topicSlug?: string; lessonSlug?: string}) {
  const { data: sessionData, isPending } = authClient.useSession();
  const { isCompleted, isBookmarked, toggleBookmark, bookmarkError, savingBookmark, markViewed, markComplete, loading } = useAcademy();

  const [savingQuiz, setSavingQuiz] = useState(false);
  const [quizError, setQuizError] = useState(false);
  const [quizStarted, setQuizStarted] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [expandedSection, setExpandedSection] = useState<string | null>('introduction');

  const topic = topicSlug ? getTopic(topicSlug) : undefined;
  const lesson = topicSlug && lessonSlug ? getLesson(topicSlug, lessonSlug) : undefined;

  useEffect(() => {
    if (sessionData?.session && lesson && topicSlug && lessonSlug && !loading) {
      void markViewed(topicSlug, lessonSlug);
    }
  }, [sessionData?.session, lesson, topicSlug, lessonSlug, loading, markViewed]);

  // Visitors and search engines read the opening of the lesson while the session check finishes.
  if (topic && lesson && !sessionData?.session) return <LessonPreview topic={topic} lesson={lesson} />;

  if (isPending || loading) {
    return (
      <main className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin mx-auto mb-3" style={{ borderColor: 'hsl(var(--primary))' }} />
          <p style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>Loading...</p>
        </div>
      </main>
    );
  }



  if (!topic || !lesson) {
    return (
      <main className="max-w-content mx-auto px-5 sm:px-6 py-xxl text-center">
        <p style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>Lesson not found.</p>
        <Link to="/learn" style={{ color: 'hsl(var(--primary))', fontFamily: 'var(--font-sans)' }}>Back to Academy</Link>
      </main>
    );
  }

  const done = isCompleted(topic.slug, lesson.slug);
  const bookmarked = isBookmarked(topic.slug, lesson.slug);
  const lessonIndex = topic.lessons.findIndex((l) => l.slug === lesson.slug);
  const prevLesson = lessonIndex > 0 ? topic.lessons[lessonIndex - 1] : null;
  const nextLesson = lessonIndex < topic.lessons.length - 1 ? topic.lessons[lessonIndex + 1] : null;

  const handleQuizSubmit = async () => {
    if (savingQuiz) return;
    setSavingQuiz(true); setQuizError(false);
    // eslint-disable-next-line security/detect-object-injection
    const correct = lesson.quiz.filter((q, i) => answers[i] === q.correctIndex).length;
    const score = lesson.quiz.length > 0 ? Math.round((correct / lesson.quiz.length) * 100) : 100;
    try { await markComplete(topic.slug, lesson.slug, score); setQuizSubmitted(true); }
    catch { setQuizError(true); } finally { setSavingQuiz(false); }
  };

  const quizScore = lesson.quiz.length > 0
    // eslint-disable-next-line security/detect-object-injection
    ? Math.round((lesson.quiz.filter((q, i) => answers[i] === q.correctIndex).length / lesson.quiz.length) * 100)
    : 100;

  const sections = [
    { key: 'introduction', label: 'Introduction', content: lesson.introduction },
    { key: 'history', label: 'History & Origins', content: lesson.history },
    { key: 'meaning', label: 'Meaning & Significance', content: lesson.meaning },
    { key: 'howToRead', label: 'How to Read / Apply', content: lesson.howToRead },
    { key: 'example', label: 'Example', content: lesson.example },
  ];

  return (
    <>
      <Helmet>
        <title>{lesson.title} — {topic.title} | Spellful Academy</title>
        <meta name="description" content={`${lesson.subtitle}. A ${lesson.level} lesson (${lesson.durationMinutes} min) in the ${topic.title} track of Spellful Academy.`} />
        <meta property="og:title" content={`${lesson.title} — Spellful Academy`} />
        <meta property="og:description" content={`${lesson.subtitle}. ${lesson.durationMinutes}-minute ${lesson.level} lesson with quiz and glossary.`} />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={`https://spellful.com/learn/${topic.slug}/${lesson.slug}`} />
        <script type="application/ld+json">{`{"@context":"https://schema.org","@type":"LearningResource","name":"${lesson.title}","description":"${lesson.subtitle}","url":"https://spellful.com/learn/${topic.slug}/${lesson.slug}","learningResourceType":"lesson","educationalLevel":"${lesson.level}","timeRequired":"PT${lesson.durationMinutes}M","isPartOf":{"@type":"Course","name":"${topic.title}","url":"https://spellful.com/learn/${topic.slug}","provider":{"@id":"https://spellful.com/#organization"}}}`}</script>
      </Helmet>

      <main>
        {/* Breadcrumb + header */}
        <section
          className="py-xl"
          style={{ background: 'hsl(var(--card-deep))', borderBottom: '1px solid hsl(var(--border))' }}
        >
          <div className="max-w-3xl mx-auto px-4">
            <div className="flex items-center gap-2 text-xs mb-4 flex-wrap" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
              <Link to="/learn" style={{ color: 'hsl(var(--muted-foreground))', textDecoration: 'none' }}>Academy</Link>
              <span>/</span>
              <Link to={`/learn/${topic.slug}`} style={{ color: 'hsl(var(--muted-foreground))', textDecoration: 'none' }}>{topic.title}</Link>
              <span>/</span>
              <span style={{ color: 'hsl(var(--foreground))' }}>{lesson.title}</span>
            </div>

            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span
                    className="text-xs px-2 py-0.5 rounded-full"
                    style={{
                      background: lesson.level === 'beginner' ? 'hsl(var(--success) / 0.15)' : lesson.level === 'intermediate' ? 'hsl(var(--warning) / 0.15)' : 'hsl(var(--destructive) / 0.15)',
                      color: lesson.level === 'beginner' ? 'hsl(var(--success))' : lesson.level === 'intermediate' ? 'hsl(var(--warning))' : 'hsl(var(--destructive))',
                      fontFamily: 'var(--font-sans)',
                    }}
                  >
                    {lesson.level}
                  </span>
                  <div className="flex items-center gap-1 text-xs" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
                    <Clock className="w-3 h-3" />
                    {lesson.durationMinutes} min
                  </div>
                  {done && (
                    <div className="flex items-center gap-1 text-xs" style={{ color: 'hsl(var(--success))', fontFamily: 'var(--font-sans)' }}>
                      <CheckCircle className="w-3 h-3" />
                      Completed
                    </div>
                  )}
                </div>
                <h1 className="text-3xl md:text-4xl" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
                  {lesson.title}
                </h1>
                <p className="text-base mt-1" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
                  {lesson.subtitle}
                </p>
              </div>

              <button
                disabled={savingBookmark} aria-pressed={bookmarked}
                onClick={() => void toggleBookmark(topic.slug, lesson.slug)}
                className="shrink-0 p-2 rounded-xl transition-opacity hover:opacity-70"
                style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))' }}
                aria-label={bookmarked ? 'Remove lesson from Grimoire' : 'Save lesson to Grimoire'}
              >
                {bookmarked
                  ? <BookmarkCheck className="w-5 h-5" style={{ color: 'hsl(var(--primary))' }} />
                  : <Bookmark className="w-5 h-5" style={{ color: 'hsl(var(--muted-foreground))' }} />
                }
              </button>
              {bookmarkError && <p role="alert">{bookmarkError}</p>}
            </div>
          </div>
        </section>

        {/* Lesson content */}
        <section className="py-xl">
          <div className="max-w-3xl mx-auto px-4">
            {/* Accordion sections */}
            <div className="flex flex-col gap-3 mb-8">
              {sections.map((sec) => (
                <div
                  key={sec.key}
                  className="rounded-2xl overflow-hidden"
                  style={{ border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))' }}
                >
                  <button
                    onClick={() => setExpandedSection(expandedSection === sec.key ? null : sec.key)}
                    className="w-full flex items-center justify-between px-6 py-4 text-left transition-opacity hover:opacity-80"
                    style={{ background: 'transparent' }}
                  >
                    <span className="text-lg" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
                      {sec.label}
                    </span>
                    {expandedSection === sec.key
                      ? <ChevronUp className="w-4 h-4 shrink-0" style={{ color: 'hsl(var(--muted-foreground))' }} />
                      : <ChevronDown className="w-4 h-4 shrink-0" style={{ color: 'hsl(var(--muted-foreground))' }} />
                    }
                  </button>
                  {expandedSection === sec.key && (
                    <div className="px-6 pb-6">
                      <p className="text-base leading-relaxed" style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)' }}>
                        {sec.content}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Vocabulary */}
            {lesson.vocabulary.length > 0 && (
              <div className="mb-8">
                <h2 className="text-2xl mb-4" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
                  Key Terms
                </h2>
                <div className="flex flex-col gap-3">
                  {lesson.vocabulary.map((v) => (
                    <div
                      key={v.term}
                      className="p-4 rounded-xl"
                      style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))' }}
                    >
                      <div className="font-semibold mb-1" style={{ color: 'hsl(var(--primary))', fontFamily: 'var(--font-sans)' }}>
                        {v.term}
                      </div>
                      <div className="text-sm" style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)' }}>
                        {v.definition}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Related tool */}
            {lesson.relatedTool && (
              <div
                className="flex items-center justify-between p-5 rounded-2xl mb-8"
                style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--primary) / 0.3)' }}
              >
                <div>
                  <div className="text-xs mb-1" style={{ color: 'hsl(var(--primary))', fontFamily: 'var(--font-sans)' }}>Practice what you learned</div>
                  <div className="text-base" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>{lesson.relatedTool.label}</div>
                </div>
                <Link
                  to={lesson.relatedTool.href}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm transition-opacity hover:opacity-80"
                  style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))', fontFamily: 'var(--font-sans)', textDecoration: 'none' }}
                >
                  Open Tool
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            )}

            {/* Quiz */}
            {lesson.quiz.length > 0 && (
              <div className="mb-8">
                <h2 className="text-2xl mb-4" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
                  Knowledge Check
                </h2>

                {!quizStarted && !done && (
                  <div
                    className="p-6 rounded-2xl text-center"
                    style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
                  >
                    <p className="mb-4 text-sm" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
                      {lesson.quiz.length} question{lesson.quiz.length !== 1 ? 's' : ''} to test your understanding.
                    </p>
                    <button
                      onClick={() => setQuizStarted(true)}
                      className="px-6 py-2 rounded-full text-sm font-medium transition-opacity hover:opacity-80"
                      style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))', fontFamily: 'var(--font-sans)' }}
                    >
                      Start Quiz
                    </button>
                  </div>
                )}

                {quizStarted && (
                  <div className="flex flex-col gap-6">
                    {lesson.quiz.map((q, qi) => (
                      <div
                        key={qi}
                        className="p-6 rounded-2xl"
                        style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
                      >
                        <p className="text-base mb-4" style={{ fontFamily: 'var(--font-sans)', color: 'hsl(var(--foreground))' }}>
                          <span className="font-semibold" style={{ color: 'hsl(var(--primary))' }}>Q{qi + 1}.</span> {q.question}
                        </p>
                        <div className="flex flex-col gap-2">
                          {q.options.map((opt, oi) => {
                            // eslint-disable-next-line security/detect-object-injection
                            const selected = answers[qi] === oi;
                            const correct = oi === q.correctIndex;
                            const showResult = quizSubmitted;
                            return (
                              <button
                                key={oi}
                                onClick={() => !quizSubmitted && setAnswers((prev) => ({ ...prev, [qi]: oi }))}
                                disabled={quizSubmitted}
                                className="text-left px-4 py-3 rounded-xl text-sm transition-all"
                                style={{
                                  fontFamily: 'var(--font-sans)',
                                  border: `1px solid ${showResult && correct ? 'hsl(var(--success))' : showResult && selected && !correct ? 'hsl(var(--destructive))' : selected ? 'hsl(var(--primary))' : 'hsl(var(--border))'}`,
                                  background: showResult && correct ? 'hsl(var(--success) / 0.1)' : showResult && selected && !correct ? 'hsl(var(--destructive) / 0.1)' : selected ? 'hsl(var(--primary) / 0.1)' : 'hsl(var(--muted))',
                                  color: 'hsl(var(--foreground))',
                                  cursor: quizSubmitted ? 'default' : 'pointer',
                                }}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {(quizSubmitted) && (
                          <p className="mt-3 text-sm" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    ))}

                    {!quizSubmitted && (
                      <button
                        onClick={() => void handleQuizSubmit()}
                        disabled={savingQuiz || Object.keys(answers).length < lesson.quiz.length}
                        className="px-6 py-3 rounded-full font-medium transition-opacity hover:opacity-80 disabled:opacity-40"
                        style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))', fontFamily: 'var(--font-sans)' }}
                      >
                        Submit Answers
                      </button>
                    )}

                    {(quizSubmitted) && (
                      <div
                        className="p-5 rounded-2xl text-center"
                        style={{ background: quizScore >= 70 ? 'hsl(var(--success) / 0.1)' : 'hsl(var(--warning) / 0.1)', border: `1px solid ${quizScore >= 70 ? 'hsl(var(--success))' : 'hsl(var(--warning))'}` }}
                      >
                        <CheckCircle className="w-8 h-8 mx-auto mb-2" style={{ color: quizScore >= 70 ? 'hsl(var(--success))' : 'hsl(var(--warning))' }} />
                        <p className="text-lg font-semibold" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
                          {quizScore >= 70 ? 'Great work!' : 'Keep practicing!'}
                        </p>
                        <p className="text-sm" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
                          Lesson marked complete.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {quizError && <p role="alert">Your quiz could not be saved. Try submitting again.</p>}
                {done && !quizStarted && (
                  <div
                    className="p-5 rounded-2xl text-center"
                    style={{ background: 'hsl(var(--success) / 0.1)', border: '1px solid hsl(var(--success))' }}
                  >
                    <CheckCircle className="w-8 h-8 mx-auto mb-2" style={{ color: 'hsl(var(--success))' }} />
                    <p className="text-base" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
                      You completed this lesson!
                    </p>
                    <button
                      onClick={() => { setQuizStarted(true); setAnswers({}); setQuizSubmitted(false); }}
                      className="mt-3 text-sm transition-opacity hover:opacity-70"
                      style={{ color: 'hsl(var(--primary))', fontFamily: 'var(--font-sans)', background: 'none', border: 'none', cursor: 'pointer' }}
                    >
                      Retake quiz
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="mt-3 border-t border-border pt-3"><ResourceFeedShare path={'/learn/' + topic.slug + '/' + lesson.slug} title={lesson.title} label="Share lesson to feed" /></div>
            <CovenConversation source={'lesson:' + topic.slug + ':' + lesson.slug} label="Lesson discussion" />
            {/* Prev / Next navigation */}
            <div className="flex items-center justify-between gap-4 pt-4" style={{ borderTop: '1px solid hsl(var(--border))' }}>
              {prevLesson ? (
                <Link
                  to={`/learn/${topic.slug}/${prevLesson.slug}`}
                  className="flex items-center gap-2 text-sm transition-opacity hover:opacity-70"
                  style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)', textDecoration: 'none' }}
                >
                  <ArrowLeft className="w-4 h-4" />
                  {prevLesson.title}
                </Link>
              ) : (
                <Link
                  to={`/learn/${topic.slug}`}
                  className="flex items-center gap-2 text-sm transition-opacity hover:opacity-70"
                  style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)', textDecoration: 'none' }}
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to {topic.title}
                </Link>
              )}

              {nextLesson && (
                <Link
                  to={`/learn/${topic.slug}/${nextLesson.slug}`}
                  className="flex items-center gap-2 text-sm transition-opacity hover:opacity-70"
                  style={{ color: 'hsl(var(--primary))', fontFamily: 'var(--font-sans)', textDecoration: 'none' }}
                >
                  {nextLesson.title}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
            {!nextLesson && topic.lessons.every(item => isCompleted(topic.slug, item.slug)) && (
              <PlusNote className="mt-6">
                <PlusLink /> members help keep lessons like this one free for everyone.
              </PlusNote>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
