/** Some browsers keep a page from reading what it drew, against being followed, and hand out white or noise instead. */
export const tellsTheTruth = (context: CanvasRenderingContext2D): boolean => {
  context.fillStyle = 'rgb(32, 96, 160)';
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
  context.clearRect(0, 0, 1, 1);
  return red === 32 && green === 96 && blue === 160;
};

/** Before a page is drawn that goes into a file as a picture. A file full of noise is worse than none. */
export const expectTheTruth = (context: CanvasRenderingContext2D): void => {
  if (tellsTheTruth(context)) return;
  throw new Error(
    'This browser does not let the editor read the pictures it draws, and would put noise in your file. Allow that for this site in its privacy settings, or use another browser.',
  );
};
