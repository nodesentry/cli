import { RuleTester } from 'eslint';
import { builtinRules } from 'eslint/use-at-your-own-risk';
import tseslint from 'typescript-eslint';

import { noDoubleCastRule } from './no-double-casts.cjs';

const ruleTester = new RuleTester({
  languageOptions: { parser: tseslint.parser },
});

const options = [...noDoubleCastRule];
const doubleCast = [{ message: noDoubleCastRule[0].message }];
const neverCast = [{ message: noDoubleCastRule[1].message }];

ruleTester.run('no-double-casts', builtinRules.get('no-restricted-syntax'), {
  valid: [
    { code: 'const a = b as Plan;', options },
    { code: 'const a = b as unknown;', options },
    { code: 'const a = (b as unknown) satisfies Plan;', options },
    { code: 'const a = b as Plan as Other;', options },
  ],
  invalid: [
    { code: 'const a = b as unknown as Plan;', options, errors: doubleCast },
    { code: 'const a = (b as unknown) as Plan;', options, errors: doubleCast },
    { code: 'f(b as never);', options, errors: neverCast },
  ],
});

console.log('no-double-casts: all tests passed');
