// Draft pages for privacy and terms. They describe the form and the storage that the site really uses (WB-0906).
import { esc } from '../http.mjs';
import { longDate } from './render.mjs';

export function legalPages(site) {
  const b = site.business, fields = site.content.form.fields.map((f) => f.label.toLowerCase()), who = `${b.legal_name || b.name}${b.address ? `, ${b.address}` : ''}`;
  const reach = [b.email && `email ${b.email}`, b.phone && `phone ${b.phone}`].filter(Boolean).join(' or ') || '[[TO CONFIRM: contact for privacy questions (H1)]]';
  const p = (t) => `<p>${esc(t)}</p>`, h = (t) => `<h2>${esc(t)}</h2>`, day = longDate(site.date), php = site.sender === 'php';
  const privacy = site.legal?.privacy ? site.legal.privacy.split(/\n{2,}/).map((x) => (x.startsWith('# ') ? h(x.slice(2)) : p(x))).join('') : [
    p(`This page says what ${b.name} does with the details you give on this website. It was last changed on ${day}.`),
    h('Who is responsible'), p(`${who}. You can reach us by ${reach}.`),
    php ? h('The enquiry form') + p(`The form asks for: ${fields.join(', ')}. We use these details to answer your enquiry and for nothing else. When you press Send, the message is kept on the server of this website and is sent to our mailbox by email.${site.content.auto_reply.body ? ' If you give an email address, you receive one automatic reply.' : ''}`) + h('How long we keep it') + p('We keep an enquiry as long as we need it to answer you and to do the work that follows from it. You can ask us to delete it earlier.') : h('When you contact us') + p('This website has no form. If you call, write an email or send a WhatsApp message, we use what you tell us to answer you.'),
    h('To limit misuse'), p(php ? 'For one day the server keeps a mark made from your network address, to stop floods of messages. The company that hosts the website may keep its own technical records of visits.' : 'The company that hosts the website may keep its own technical records of visits.'),
    h('Cookies and counting visitors'), p('This website sets no cookies and uses no outside service that follows visitors.'),
    h('Links to other services'), p('The buttons for WhatsApp, maps and social pages lead to services of other companies. Their own privacy rules apply there.'),
    h('Your rights'), p(`You can ask what we hold about you, have it corrected or deleted, and take back your agreement. Write to us by ${reach}. If you are not content with our answer, you can complain to the authority responsible for data protection.`),
  ].join('');
  const terms = site.legal?.terms ? site.legal.terms.split(/\n{2,}/).map((x) => (x.startsWith('# ') ? h(x.slice(2)) : p(x))).join('') : [
    p(`These terms are for the use of this website. They were last changed on ${day}.`),
    h('Who runs this website'), p(`${who}.`),
    h('What the website is for'), p('The website describes what we offer. It is not a binding offer. An order, a booking or a contract begins only when we have agreed on it with you directly.'),
    h('Prices and details'), p('Prices and times are those we set on the date shown beside them. Please ask us for the current ones before you decide.'),
    h('Texts and pictures'), p(`The texts, pictures and the logo belong to ${b.name} or are used with permission. Please ask before you use them elsewhere.`),
    h('Links'), p('We are not responsible for the content of other websites that we link to.'),
    h('Law'), p('Indian law applies.'),
  ].join('');
  const mk = (address, name, title, description, html) => ({ address, name, legal: true, title: [`${title} | ${b.name}`, `${name} page | ${b.name}`, `${name} | ${b.name}`, title].find((t) => t.length >= 30 && t.length <= 60) || title.slice(0, 60), description, h1: title, next_action: '', sections: [{ id: name.toLowerCase(), type: 'legal', layout: 'a', heading: '', text: [], items: [], button: null, source: [], state: 'drafted', html }] });
  return [
    mk('/privacy/', 'Privacy', 'Privacy: what happens with your details', `What ${b.name} does with the details you send through this website, how long they are kept, and how to have them deleted.`.slice(0, 158), privacy),
    mk('/terms/', 'Terms', 'Terms for the use of this website', `The terms for using the website of ${b.name}: what it is for, how prices are meant, and who runs it.`.slice(0, 158), terms),
  ];
}
