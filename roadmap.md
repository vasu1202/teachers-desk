# Roadmap
- [x] Phase 1: sign-up/log-in with mobile, password reset, admin dashboard, per-tool 20-day trial/cart bar, word-by-word dictation, editable headings, page language independent of resources
- [ ] Phase 2: Story Comic Studio with sample upload and lesson notes — separate agreed phase, outside Option A
- [ ] SMS expiry messages — waits on choosing an SMS provider

- [x] Option A: remove Jobs & Reminders, visible log out, reliable browser login, two-word dictation, guidance, multi-resource editable papers; verify and publish

- [x] Razorpay per-tool checkout with 20-day activation, both admin Gmail addresses with all-tool access, sign-in back on (payment window verified; a real paid order not yet made)
- [ ] Razorpay webhook added in the Razorpay dashboard — waits on the owner
- [ ] Page scanner (camera/photo → text) in the Resource Vault and tool resource pickers
- [ ] Earlier agreed, not built: single sample control in Presentation Studio, clearer multi-paper tabs, Reflective Diary always visible with sample-driven fields, My Work as plain history without duplicates, Trial ended screen

- [x] How-to guide on every tool, real tables in the lesson plan, cart wording for 20 days
- [x] Results in pop-up editors, smart dictation controls, single/multiple resource choice, cross-device saving, progress messages
- [x] Pop-ups open in the centre (phone and desktop checked); questions from any document such as a resume (bullets, contact lines, wrapped lines, merged PDF words)
- [ ] Not yet checked in the browser: question paper from an uploaded resume PDF end to end, a real paid order, the camera scanner

- [x] Bubble Desk home (small round tool bubbles on one screen) and floating tool bar instead of the side menu — built, not yet checked in the browser
- [ ] Step-by-step flow inside each tool (frame `src/core/StepFlow.tsx` is ready; not yet applied to dictation, test paper, lesson plan, slides, diary)
- [ ] Doc & PDF Studio, free for everyone: image to PDF, doc to PDF, PDF to doc, PDF page editor (libraries installed, tool not built)
- [x] Remove the old big tool tiles from the Resources screen

- [x] Compact top bar with Back, language and Logout; one small bottom-right editor Close; shared dialog scrolling and progress layering
- [x] Verify crowded pages and popup alignment on 360×670, 360×820 and 1280×1800; resource, scanner, layout and history dialogs centered with one bottom-right Close; 87 regression tests pass
