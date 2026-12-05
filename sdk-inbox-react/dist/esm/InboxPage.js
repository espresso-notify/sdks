import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId } from 'react';
import { InboxList } from './InboxList';
import { InboxTabs } from './InboxTabs';
import { useInbox } from './provider';
import { SlotsProvider, pickSlots, useSlots } from './slots';
import { useInboxTabs } from './tabs';
import { UndoHost } from './undo';
import { InboxRoot, useInboxUi } from './ui';
/** The full inbox page: title, tabs, the bar of bulk actions and the list with its states. It renders nothing when the inbox is off for the project. */
export function InboxPage(props) {
    const { headingLevel = 1, bulkActions = true } = props;
    const inbox = useInbox();
    const { translator: tr } = useInboxUi();
    const tabs = useInboxTabs();
    const titleId = useId();
    const bodyId = useId();
    const own = pickSlots(props);
    const outer = useSlots();
    const headerSlot = own.renderHeader || outer.renderHeader;
    if (inbox.unavailable)
        return null;
    const title = props.title || tr.t('panel.title');
    const items = (inbox.feeds[tabs.feedId] && inbox.feeds[tabs.feedId].items) || [];
    const Heading = `h${headingLevel}`;
    const markAllRead = () => {
        if (inbox.client && items.length)
            inbox.client.markAllRead(tabs.bulkFilter).catch(() => undefined);
    };
    return (_jsx(InboxRoot, { as: "section", className: ['esp-inbox-page', props.className].filter(Boolean).join(' '), "aria-labelledby": headerSlot ? undefined : titleId, "aria-label": headerSlot ? title : undefined, children: _jsx(SlotsProvider, { slots: own, children: _jsxs(UndoHost, { children: [headerSlot ? (headerSlot({ title, unseen: inbox.unseen, unread: inbox.unread, canMarkAllRead: items.length > 0, markAllRead })) : (_jsx("div", { className: "esp-inbox-page-header", children: _jsx(Heading, { id: titleId, className: "esp-inbox-page-title", children: title }) })), inbox.identified ? _jsx(InboxTabs, { tabs: tabs.tabs, value: tabs.selected, onChange: tabs.select, controls: bodyId }) : null, _jsx("div", { id: bodyId, role: tabs.show ? 'tabpanel' : undefined, "aria-labelledby": tabs.show ? `esp-inbox-tab-${tabs.selected}` : undefined, children: _jsx(InboxList, { feed: tabs.feedId, filter: tabs.filter, tab: tabs.show ? tabs.tabs.find((t) => t.id === tabs.selected) : null, bulkFilter: tabs.bulkFilter, bulkActions: bulkActions && inbox.identified, onAction: props.onAction }) })] }) }) }));
}
