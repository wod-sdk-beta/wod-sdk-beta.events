import { createLanguageTexts, createLoadedLanguage, provideLocale } from '@wod-sdk-beta/fe/foundation/i18n';
import { computed, toValue, watch, type MaybeRefOrGetter } from 'vue';
import { EventsLocale } from './EventsLocale';

/** Holds the sdk components' own words by language; a table loads when its language is first asked for. */
const sdkWords = createLanguageTexts<EventsLocale, Readonly<Record<string, string>>>({
  [EventsLocale.En]: {},
  [EventsLocale.Ru]: () =>
    import('@wod-sdk-beta/fe/foundation/i18n/messages/ru').then((entry) => entry.RussianSdkMessages),
  [EventsLocale.Uz]: () =>
    import('@wod-sdk-beta/fe/foundation/i18n/messages/uz').then((entry) => entry.UzbekSdkMessages),
});

/** Gives the sdk components below the caller the words and formats of `locale`. */
export function provideSdkLocale(locale: MaybeRefOrGetter<EventsLocale>): void {
  const { language, show } = createLoadedLanguage<EventsLocale>(EventsLocale.En, [sdkWords]);
  watch(
    () => toValue(locale),
    (next) => void show(next),
    { immediate: true },
  );
  provideLocale(
    language,
    computed(() => sdkWords.of(language.value)),
  );
}
