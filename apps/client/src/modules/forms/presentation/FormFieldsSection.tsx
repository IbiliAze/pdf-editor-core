////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useFormView } from '../application/formView';
////////////////////////////////////////////////////////////////////////////////////////??

const FormFieldsSection = () => {
  const show = useFormView(s => s.show);
  return (
    <section className="panel-section">
      <label className="checkline">
        <input type="checkbox" checked={show} onChange={event => useFormView.setState({ show: event.target.checked })} />
        <strong>Show form fields</strong>
      </label>
      <span className="hint">Fillable fields are outlined on the page while this is on.</span>
    </section>
  );
};

export default FormFieldsSection;
