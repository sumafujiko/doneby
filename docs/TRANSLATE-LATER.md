# Translate later

Texts without Japanese and German. The app shows them in English until one later round does them all.
Written by `npm run translate:list` (also part of `npm run build`); don't edit it by hand.

To translate: add a row `'English': ['Japanese', 'German']` to `src/core/texts.ts`, keep every `{placeholder}`, and run
the script again. Labels go into `src/core/i18n.ts`, patch notes into their own file in `changes/`.

**0 texts, 0 labels, 0 patch notes.**
