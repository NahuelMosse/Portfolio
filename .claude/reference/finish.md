# Finish: small pieces, gestures and lines of copy

A person judged nine pages blind. The pages with a real idea were liked for it and lost their price in the same five places, so each one is
checked by itself: the designer before closing a round, the critic on the running page.

## 1. A small graphic piece is made like the big ones

The mark, a slider's thumb, a tape, a tag, a divider, a cursor: each is seen up close and says whether somebody thought about it.
- **It belongs to the page's surface.** It takes the edge, texture, light and line weight of what is around it. A bare triangle, circle or
  rectangle belongs only on a page that is polygonal from the first screen to the footer; among photographs it reads as unfinished.
- **It is recognised without its label.** The signature device shows the object it comes from with two or three details only that object has (the
  weave and the rounded, slightly lifted end of a tape; the irregular edge of a crumb), never one primitive with a brand colour.
- **Its joints are designed.** Where two parts meet, turn or overlap, one continuous shape or a hinge the object really has; never two shapes laid
  over each other.
- **It starts from one real object and one material.** Name both before drawing (a steel clip, an enamel lid) and keep the one gap or outline that identifies it: the clip of a pen,
  the open frame of an hourglass. Enamel, rubber, metal and glass each take the light differently; one gradient for all of them is plastic.
- **A button answers where it was touched.** The press sinks or lights from the point of contact, holds while held, and lets go on release; the keyboard presses from the centre,
  and a cancelled press leaves nothing behind.

*Check:* crop each small piece at 400 % beside the nearest photograph or large element of the page. Do they look made by the same hand? Would a person
name the object from the crop alone? A no is redrawn from a photo of the real thing or generated, or the piece leaves.

## 2. A gesture that could happen

- **The thing itself moves**, never a copy over it: a body with both arms in the picture has no third one to lift. The moving part is absent from the
  still behind it, or the whole pose changes (frames of one person, a clip scrubbed by the drag).
- **In a series of stills only what moves changes.** A generator repaints the whole picture each time, so the wall, the light, the clothes and the other arm flicker between frames.
  Build the series on one plate: the background and the still part of the body come from a single picture (the median of all the frames is a clean wall), and each frame brings only the limb, the face and
  their shadow through a soft mask, its light matched to the plate. Where a raised arm pulls the shirt, the mask goes down to where both edges meet. A clip, real or generated, does the same with a fixed camera.
  *Check:* the difference between all the frames, brightened five times, is black everywhere but the moving part.
- **It stops where the real thing stops.** The range is the joint's, the hinge's, the drawer's, written in `## Direction` with its source; a foot does not turn 180°.
- **What is attached stays attached** along the whole range: a tape on a leg follows the leg.
- **It finishes what it started.** Products ticked on a list go into the bag, the bag shows them, and taking one out undoes it. A metaphor that stops halfway is named as unfinished.

*Check:* capture at both ends, the middle and two points between, at 390 and 1440, and look at each frame as a photograph: count limbs, follow joints, find
gaps. If it cannot be made believable, the interaction is another one.

## 3. Stages that flow

The stages of a story hand over: something of the first (an object, an edge, a colour, the camera) becomes something of the next, and neither is
gone before the other has arrived. A hard cut is chosen only for a reason the viewer can tell, never because the pictures did not match.
- **Write the pair before animating:** for each change, what the outgoing stage leaves (a hand opening, a lid turning, light crossing) and what the incoming one picks up. No pair, no change yet.
- **The same object travels.** One cutout on its own layer, never one in each picture that fade into each other. Where it is held and where it lands are measured on the two pictures after layout, and again on resize.
- **Contact, release, landing.** It stays held until the hand lets go, shrinks or turns on the way, and there is a moment between stages where the whole exchange can be read.
- **On scroll, everything comes from one progress value:** position, angle, size and opacity are computed from it, never started by an event, so a jump or a return shows the right frame.
- **Reduced motion** shows each stage still, with the object already in its place.

*Check:* 20 frames per second across every change of stage, forwards and backwards. No frame is empty, jumps, or shows two unrelated pictures at half opacity.

## 4. Copy that adds

- **Cover the picture and read the line; cover the line and look at the picture.** If one repeats the other, the line leaves or says what cannot be seen: a price,
  an hour, a name, a reason, what happens next, an opinion the business would defend.
- **A device is never explained.** A dot of the «i» that is a crumb is a find; a footer line that says so spoils it. What each resource says is written
  in `design/line.md`, never on the page.
- **Beside an animation the text is at its level** or there is none. Small scene sentences, and wordplay that gives no fact, are filler with a voice.

*Check:* list every line of the page with what the reader knows after it and did not before. A line with nothing in that column leaves.

## 5. Pictures that pass as photographs

Generated pictures are welcome, people included, and nobody should be able to tell. What gives them away is less the skin than the request: a person on
an empty flat backdrop, in plain cream clothes, evenly lit, all in focus, doing nothing in particular. Asked for as a photograph somebody took at a real moment, the same model passes.
- **A place, not a backdrop.** A real room or street with the two or three things people left there. The page's colour enters as something that exists (a painted wall, a vinyl
  table, an enamel tabletop, a sheet of paper that takes the shadow), at full strength.
- **A moment, not a pose.** Somebody halfway through something, looking at it and not at the lens; a small, ordinary expression (asked for large, it comes out acted).
- **Written from a real one.** Look at a photograph somebody took of the same act or place and describe one like it, before writing the request (`codex-images.md`).
- **A photographer.** Where they stood, one lens and aperture, what the frame cuts off, what is out of focus. One source of light with a direction, and shadows with an edge.
- **Bright and in colour** unless the line says otherwise: «documentary» alone returns grey, underexposed rooms.
- **Two or three accidents, no more** (a rolled cuff, crumbs, a scuffed wall). A list of ten looks staged.
- **Movement is several pictures of one person**, each made from the first as its reference, or one body with real blur; never see-through limbs.
- **Bare surfaces:** «club shirt», «poster» or «label» come back with real brands and false words. Ask for plain unprinted cloth and bare walls.

*Check:* each picture at 100 % beside a real photograph of the same act, then the whole set together. Hands, feet on the floor, cloth where it folds, shadows that agree with the source, holes
and grain with no repeated shape, no brand and no lettering. Then the question: would anyone ask whether it is AI? A yes changes the request (place, moment, light), not the adjectives about skin.
The recipe, with requests that passed, is `codex-images.md`. A generated person is never presented as the client's staff, patient or customer.

**A real thing drawn by code or pasted as a cutout** is judged the same way, and it fails by where it is put before it fails by how it is painted:
- **The side a person sees.** The side that explains an object best is often one nobody sees while using it. From in front of a clothesline a peg is a narrow flat strip; its open «V» is the side view, and there it reads as a cartoon.
- **Its real size and place.** Measure its size against its neighbour in a photograph, where it touches, how many there are and how far apart. The part that holds is small beside what it holds.
- **It does its job in plain sight.** What holds is seen holding: cloth hangs from its pegs, sags between them and gathers at each one. Laid along the rope, the pegs are decoration.
- **Cloth, skin, food, wood and water start from a photograph.** Simulated cloth moves well and still reads as plastic. Ask the generator for the photograph and for the same
  frame without the object, cut the object out by their difference, and let a shader sway only that part over the empty wall, more the further it is from what holds it.
- **A material somebody would want.** Good movement does not save plain cloth, wood or paper: said in two words («printed sheet», «blue towel»), a person recognises it and would have it at home.

- **A cutout that moves keeps its cut edge hidden.** An animal, a person or a plant cropped at the bottom stands behind something, sinks into the ground or
  fades there, with margin for the whole of its travel. Check at both ends of the movement and at 390 px, not at rest.
- **One light for the scene.** Pictures placed together share the side the light comes from, its warmth and its contrast; the one that does not match is regraded or replaced.
- **The same object is the same in every picture:** which way it faces, its colours, its marks, how many parts it has. A toy horse that looks left in one photograph and right in the other
  reads as two products. The first picture goes as reference of the rest.

*Check:* two or three photographs of the same thing in use, found before drawing it and put beside the capture before anyone is shown it.

## 6. A product screen that answers

Restraint is about colour and ornament, never about response. Every row, chart mark, figure, filter and chip that can be opened, compared or changed
answers to the pointer, the press and the keyboard, and what changes is seen travelling to where it lands. A figure that changes moves from the old value, related marks light together
(a row and its bar, a person and their hours), and a thing that can be moved is moved by hand, with its button as the other way. Durations are those of `modern-interface.md`.
**One set of data feeds the whole screen:** an approval, a swap or a payment changes every total, chart and count that depends on it, once, and undoing it brings them all back. A control that changes only its own label is a prop.
*Check:* go over every object of the first viewport with pointer, press and keys, and list the ones that gave nothing back; each gets a response or stops looking like it should have one.
