---
sakto: minor
---

`sakto install -d <folder>` now syncs the folder with the checkout: it adds new skills, updates
changed ones and removes skills the checkout dropped. Pulling `main` does the same. Skill names,
chosen subsets and `sakto update` are gone. Folders installed with chosen skills get every skill on
the next sync.
