import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';

// ESLint 9 flat config.
//
// Replaces the deprecated .eslintignore, which ESLint 9 no longer reads (and
// which still referenced a since-renamed image file). eslint-config-next v16
// ships flat config natively, so it is spread in directly rather than wrapped
// in FlatCompat.
export default [
    {
        ignores: [
            'node_modules/**',
            '.next/**',
            'src/generated/**',
            'out/**',
            'build/**',
            'tests/**',
            'backups/**',
            'whistle-inn-vercel/**',
            'next-env.d.ts',
            // Other sessions' git worktrees: full copies of the repo.
            '.claude/**',
        ],
    },

    ...(Array.isArray(nextCoreWebVitals) ? nextCoreWebVitals : [nextCoreWebVitals]),

    {
        rules: {
            // <style jsx> / <style jsx global> are styled-jsx, which Next
            // supports natively. The core react plugin doesn't know these
            // attributes and reports them as unknown DOM properties.
            'react/no-unknown-property': ['error', { ignore: ['jsx', 'global'] }],

            // The rules below are legitimate and worth fixing, but they flag
            // long-standing patterns across the codebase rather than anything
            // new. They are warnings so they stay visible without failing the
            // build; promote them back to 'error' as the code is cleaned up.
            //
            //   react-hooks/set-state-in-effect  (27)  every "load data when
            //     the panel opens" effect. The checker flags any setState it
            //     can reach from an effect, even after an await or through
            //     useEffectEvent; clearing it means moving each loader into
            //     its effect (or a data library). Harmless as written.
            //   react/no-unescaped-entities     (13)  cosmetic: apostrophes.
            //
            // set-state-in-render, purity and immutability were cleaned up
            // on 2026-12-07 and are errors again (the recommended default).
            'react-hooks/set-state-in-effect': 'warn',
            'react/no-unescaped-entities': 'warn',
        },
    },
];
