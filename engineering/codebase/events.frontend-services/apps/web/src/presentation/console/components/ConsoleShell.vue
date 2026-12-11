<script setup lang="ts">
import { Button } from '@wod-sdk-beta/fe/presentation/actions';
import { InertPill } from '@wod-sdk-beta/fe/presentation/display';
import { AppFrame, type AppFrameAccount } from '@wod-sdk-beta/fe/presentation/layout';
import { SidebarMenu, SidebarMenuItem } from '@wod-sdk-beta/fe/presentation/nav';
import {
  SelectPicker,
  SelectPickerContent,
  SelectPickerItem,
  SelectPickerTrigger,
  SelectPickerValue,
} from '@wod-sdk-beta/fe/presentation/forms';
import { EventsLocaleValues, FailureNotice, type EventsLocale } from '@wod-sdk-beta/fe-events/kit';
import { computed } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useConsole } from '../../../application/console/UseConsole';
import { useSystemStatus } from '../../../application/system/UseSystemStatus';
import { consoleText, type ConsoleMessageKey } from '../../../domain/console/ConsoleMessages';
import { catalogQueryParameter, ConsolePaths } from '../../../domain/console/ConsolePaths';
import { organizationLabel, personLabel } from '../../../domain/session/ConsoleSession';

/**
 * Frames every console page: the navigation, the catalog picker, the language, the person and organization signed in
 * through Identity's BFF — or the way to sign in — and the running versions. Pages render only for a live session.
 */
defineOptions({ name: 'ConsoleShell' });

const app = useConsole();
const route = useRoute();
const { status } = useSystemStatus();
const appVersion = __APP_VERSION__;
const locale = app.locale;

const session = computed(() => (app.session.value?.isAuthenticated ? app.session.value : null));
const signedOut = computed(() => app.session.value?.isAuthenticated === false);
const links = computed(() =>
  (
    [
      ['review', ConsolePaths.review],
      ['observations', ConsolePaths.observations],
      ['events', ConsolePaths.events],
      ['intake', ConsolePaths.intake],
      ['imports', ConsolePaths.imports],
      ['digests', ConsolePaths.digests],
    ] as const satisfies readonly (readonly [ConsoleMessageKey, string])[]
  ).map(([key, path]) => ({
    key,
    to: { path, query: app.catalog.value ? { [catalogQueryParameter]: app.catalog.value.slug } : {} },
  })),
);
const text = (key: ConsoleMessageKey, params?: Record<string, string>) => consoleText(key, locale.value, params);
const pageLabel = computed(() => {
  const current = links.value.find((link) => link.to.path === route.path);
  return text(current?.key ?? 'title');
});
const account = computed<AppFrameAccount | undefined>(() => {
  const user = session.value;
  if (!user) return undefined;
  return {
    name: personLabel(user.person),
    description: user.organization ? organizationLabel(user.organization) : undefined,
    avatarSrc: user.person.picture,
    showAppearance: false,
    onSignOut: app.signOut,
    signOutLabel: text('signOut'),
  };
});
function setLocale(value: EventsLocale | null) {
  if (value) locale.value = value;
}
</script>

<template>
  <AppFrame
    :version="appVersion"
    :running-version="status?.version"
    :crumbs="[pageLabel]"
    :account="account"
    :has-navigation="!!session"
    content-max-width="72rem"
    collapse-storage-key="events.console.sidebar-collapsed"
  >
    <template #brand="{ isRail }">
      <RouterLink :to="links[0]!.to" :aria-label="text('title')" class="truncate font-semibold">
        {{ isRail ? 'E' : text('title') }}
      </RouterLink>
    </template>
    <template #nav="{ isRail }">
      <SidebarMenu :is-collapsed="isRail" v-bind="{ 'aria-label': text('title') }">
        <SidebarMenuItem v-for="link in links" :key="link.key" :is-active="link.to.path === route.path" as-child>
          <template v-if="isRail" #icon>{{ text(link.key).slice(0, 2) }}</template>
          <RouterLink :to="link.to" :title="isRail ? text(link.key) : undefined">
            <span data-sidebar-menu-label>{{ text(link.key) }}</span>
          </RouterLink>
        </SidebarMenuItem>
      </SidebarMenu>
    </template>
    <template #bar-end>
      <div class="flex min-w-0 flex-wrap items-center gap-2 text-sm">
        <div v-if="app.catalogs.value?.length" class="flex items-center gap-2">
          <span class="hidden text-muted-foreground lg:inline">{{ text('catalog') }}</span>
          <SelectPicker
            :model-value="app.catalog.value?.slug ?? null"
            name="catalog"
            @update:model-value="(slug) => slug && app.selectCatalog(slug)"
          >
            <SelectPickerTrigger
              size="sm"
              class="w-28 sm:w-40 lg:w-56"
              v-bind="{ 'aria-label': text('catalog') }"
              data-test="console-catalog"
            >
              <SelectPickerValue />
            </SelectPickerTrigger>
            <SelectPickerContent>
              <SelectPickerItem
                v-for="item in app.catalogs.value"
                :key="item.slug"
                :item-key="item.slug"
                :label="item.name"
              />
            </SelectPickerContent>
          </SelectPicker>
        </div>
        <SelectPicker :model-value="locale" name="locale" @update:model-value="setLocale">
          <SelectPickerTrigger
            size="sm"
            width="5rem"
            v-bind="{ 'aria-label': text('language') }"
            data-test="console-locale"
          >
            <SelectPickerValue />
          </SelectPickerTrigger>
          <SelectPickerContent>
            <SelectPickerItem v-for="item in EventsLocaleValues" :key="item" :item-key="item" :label="item" />
          </SelectPickerContent>
        </SelectPicker>
        <a
          v-if="signedOut"
          :href="app.signInHref()"
          class="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground"
          data-test="sign-in"
        >
          {{ text('signIn') }}
        </a>
      </div>
    </template>

    <section class="min-w-0 space-y-4">
      <p v-if="!app.session.value && !app.sessionFailed.value" role="status" class="text-muted-foreground">
        {{ text('checkingSession') }}
      </p>
      <div v-else-if="app.sessionFailed.value" class="flex flex-wrap items-center gap-3" role="alert">
        <span>{{ text('sessionFailed') }}</span>
        <Button size="sm" variant="outline" @click="app.reloadSession()">{{ text('retry') }}</Button>
      </div>
      <section
        v-else-if="signedOut"
        class="max-w-lg space-y-4 rounded-lg border border-border p-6"
        data-test="sign-in-panel"
      >
        <p>{{ text('signInPrompt') }}</p>
        <a
          :href="app.signInHref()"
          class="inline-block rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground"
        >
          {{ text('signIn') }}
        </a>
      </section>
      <template v-else-if="session">
        <p
          v-if="!session.organization"
          class="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground"
          role="alert"
        >
          {{ text('noOrganization') }}
        </p>
        <p
          v-else-if="!app.canReview.value"
          class="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground"
          role="alert"
          data-test="missing-review"
        >
          {{ text('missingReview', { organization: organizationLabel(session.organization) }) }}
        </p>
        <FailureNotice v-if="app.catalogsFailure.value" :failure="app.catalogsFailure.value" :locale="locale" />
        <p v-else-if="app.catalogs.value && !app.catalogs.value.length" class="text-sm text-muted-foreground">
          {{ text('noCatalogs') }}
        </p>
        <slot></slot>
      </template>
    </section>

    <footer class="mt-8 flex gap-2">
      <span class="contents" aria-label="App version">
        <InertPill>{{ text('appVersion', { version: appVersion }) }}</InertPill>
      </span>
      <span v-if="status" class="contents" aria-label="API version">
        <InertPill>{{ text('apiVersion', { version: status.version }) }}</InertPill>
      </span>
    </footer>
  </AppFrame>
</template>
