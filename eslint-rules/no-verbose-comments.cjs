const MAX_CONTENT_LINES = 2;

const MONTH =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

const BANNED = [
  [/\b\d{4}-\d{2}-\d{2}\b/, 'a date'],
  [
    new RegExp(`\\b(?:${MONTH})\\b\\.?\\s+(?:\\d{1,2},?\\s+)?\\d{4}\\b`, 'i'),
    'a date',
  ],
  [/\b(verified|confirmed)\b/i, '"verified" or "confirmed"'],
  [/https?:\/\//, 'a URL'],
  [/\bPRs?\s*#\d+|(?<![\w-])#\d{2,}/, 'a PR number'],
  [/["'`][^"'`]{25,}["'`]/, 'a long quoted string'],
];

const DIRECTIVE =
  /^\s*(eslint|globals?|jsx|prettier|@ts-|istanbul|c8|v8|biome|#__PURE__|@jsx|@license|@preserve)/;

const stripMarkers = (text) => text.replace(/^\s*\*?\s*/, '').trim();

const contentLineNumbers = (comment) =>
  comment.value
    .split('\n')
    .map((text, index) => ({
      line: comment.loc.start.line + index,
      text: stripMarkers(text),
    }))
    .filter(({ text }) => text !== '')
    .map(({ line }) => line);

const isDirective = (comment) =>
  DIRECTIVE.test(
    comment.value
      .split('\n')
      .map(stripMarkers)
      .find((text) => text !== '') ?? '',
  );

const isAdjacent = (comment, previous, sourceCode) =>
  previous !== undefined &&
  comment.loc.start.line === previous.loc.end.line + 1 &&
  sourceCode.lines[previous.loc.end.line - 1]
    .slice(previous.loc.end.column)
    .trim() === '';

const groupAdjacent = (comments, sourceCode) =>
  comments.reduce((groups, comment) => {
    const currentGroup = groups[groups.length - 1];
    if (
      isAdjacent(comment, currentGroup?.[currentGroup.length - 1], sourceCode)
    ) {
      currentGroup.push(comment);
    } else {
      groups.push([comment]);
    }
    return groups;
  }, []);

const bannedTokenIn = (comment) =>
  BANNED.find(([pattern]) => pattern.test(comment.value))?.[1];

module.exports = {
  rules: {
    'no-verbose-comments': {
      meta: {
        type: 'suggestion',
        docs: {
          description:
            'Comments state a constraint in at most two lines; narrative and evidence belong in the PR or ticket',
        },
        schema: [],
        messages: {
          tooLong:
            'Comment is {{lines}} lines (max {{max}}). A long comment means the code needs a better name, an extraction, or a test - not prose. Move the narrative to the PR body or the ticket.',
          banned:
            'Comment contains {{what}}, which goes stale here. Move it to the PR body or the ticket and leave only the constraint.',
        },
      },

      create(context) {
        const sourceCode = context.sourceCode ?? context.getSourceCode();

        return {
          Program() {
            const shebangLine = sourceCode.lines[0]?.startsWith('#!') ? 1 : 0;

            const comments = sourceCode
              .getAllComments()
              .filter(
                (comment) =>
                  comment.loc.start.line !== shebangLine &&
                  !isDirective(comment),
              );

            comments.forEach((comment) => {
              const what = bannedTokenIn(comment);
              if (what !== undefined) {
                context.report({
                  node: comment,
                  messageId: 'banned',
                  data: { what },
                });
              }
            });

            groupAdjacent(comments, sourceCode).forEach((group) => {
              const lines = group.flatMap(contentLineNumbers);
              if (lines.length > MAX_CONTENT_LINES) {
                context.report({
                  loc: { line: lines[MAX_CONTENT_LINES], column: 0 },
                  messageId: 'tooLong',
                  data: { lines: lines.length, max: MAX_CONTENT_LINES },
                });
              }
            });
          },
        };
      },
    },
  },
};
