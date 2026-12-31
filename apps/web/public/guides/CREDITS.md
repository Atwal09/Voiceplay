# Guide character portraits

These photographs are the faces of the app's five guide characters (600 × 750, face-centred crop). They are
shown wherever a guide appears: the sign-in and sign-up greeting, the guide picker, the profile cover, the
tutorial overlay and the reward / level-up celebrations. The same files are used for accounts whose avatar is a
guide (`preset:<key>`).

| File | Guide | Source | Photographer | Licence |
| --- | --- | --- | --- | --- |
| `luna.jpg` | Luna | [Unsplash](https://unsplash.com/photos/photo-1580489944761-15a19d654956) | credited on the photo page | Unsplash License |
| `zayn.jpg` | Zayn | [Unsplash](https://unsplash.com/photos/photo-1492562080023-ab3db95bfbce) | credited on the photo page | Unsplash License |
| `noor.jpg` | Noor | [Wikimedia Commons: Mina Amira Smiling.jpg](https://commons.wikimedia.org/wiki/File:Mina_Amira_Smiling.jpg) | Fusionrecordsmy | CC BY-SA 4.0 |
| `omar.jpg` | Omar | [Unsplash](https://unsplash.com/photos/photo-1599566150163-29194dcaad36) | credited on the photo page | Unsplash License |
| `ember.jpg` | Ember | [Unsplash](https://unsplash.com/photos/photo-1523264939339-c89f9dadde2e) | credited on the photo page | Unsplash License |

The Unsplash License allows free commercial and non-commercial use without permission; attribution is not
required (but appreciated). An Unsplash photo ID is `https://images.unsplash.com/<Photo>`.

`noor.jpg` is a cropped, resized copy of a CC BY-SA 4.0 work: the crop is shared under the same licence,
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

To change a guide's face, overwrite its file with a portrait-orientation image (4:5, at least 600 × 750, the
face centred in the upper half) and update this table. The list of guides itself is in `services/api/src/routes/config.ts`.
