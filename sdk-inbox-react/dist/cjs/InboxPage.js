"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InboxPage = InboxPage;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const InboxList_1 = require("./InboxList");
const InboxTabs_1 = require("./InboxTabs");
const provider_1 = require("./provider");
const slots_1 = require("./slots");
const tabs_1 = require("./tabs");
const undo_1 = require("./undo");
const ui_1 = require("./ui");
/** The full inbox page: title, tabs, the bar of bulk actions and the list with its states. It renders nothing when the inbox is off for the project. */
function InboxPage(props) {
    const { headingLevel = 1, bulkActions = true } = props;
    const inbox = (0, provider_1.useInbox)();
    const { translator: tr } = (0, ui_1.useInboxUi)();
    const tabs = (0, tabs_1.useInboxTabs)();
    const titleId = (0, react_1.useId)();
    const bodyId = (0, react_1.useId)();
    const own = (0, slots_1.pickSlots)(props);
    const outer = (0, slots_1.useSlots)();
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
    return ((0, jsx_runtime_1.jsx)(ui_1.InboxRoot, { as: "section", className: ['esp-inbox-page', props.className].filter(Boolean).join(' '), "aria-labelledby": headerSlot ? undefined : titleId, "aria-label": headerSlot ? title : undefined, children: (0, jsx_runtime_1.jsx)(slots_1.SlotsProvider, { slots: own, children: (0, jsx_runtime_1.jsxs)(undo_1.UndoHost, { children: [headerSlot ? (headerSlot({ title, unseen: inbox.unseen, unread: inbox.unread, canMarkAllRead: items.length > 0, markAllRead })) : ((0, jsx_runtime_1.jsx)("div", { className: "esp-inbox-page-header", children: (0, jsx_runtime_1.jsx)(Heading, { id: titleId, className: "esp-inbox-page-title", children: title }) })), inbox.identified ? (0, jsx_runtime_1.jsx)(InboxTabs_1.InboxTabs, { tabs: tabs.tabs, value: tabs.selected, onChange: tabs.select, controls: bodyId }) : null, (0, jsx_runtime_1.jsx)("div", { id: bodyId, role: tabs.show ? 'tabpanel' : undefined, "aria-labelledby": tabs.show ? `esp-inbox-tab-${tabs.selected}` : undefined, children: (0, jsx_runtime_1.jsx)(InboxList_1.InboxList, { feed: tabs.feedId, filter: tabs.filter, tab: tabs.show ? tabs.tabs.find((t) => t.id === tabs.selected) : null, bulkFilter: tabs.bulkFilter, bulkActions: bulkActions && inbox.identified, onAction: props.onAction }) })] }) }) }));
}
