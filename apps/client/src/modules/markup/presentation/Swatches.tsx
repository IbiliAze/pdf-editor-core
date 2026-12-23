//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Swatches.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

interface Props {
  label: string;
  colours: readonly { name: string; value: string }[];
  value: string;
  onChoose: (value: string) => void;
}

/** One of a few colours. */
const Swatches = ({ label, colours, value: chosen, onChoose }: Props) => (
  <div role="group" aria-label={label} className={classes.swatches}>
    {colours.map(({ name, value }) => (
      <button
        key={value}
        type="button"
        className={classes.swatch}
        style={{ backgroundColor: value }}
        aria-label={name}
        title={name}
        aria-pressed={chosen === value}
        onClick={() => onChoose(value)}
      />
    ))}
  </div>
);

export default Swatches;
