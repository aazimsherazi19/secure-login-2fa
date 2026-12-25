import { useState } from 'react';

/** Shared form state: values, one error message, field errors and a busy flag. */
export function useForm(initial, submit) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);

  const set = (name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setFields((f) => ({ ...f, [name]: undefined }));
  };
  const bind = (name) => ({ name, value: values[name], error: fields[name], onChange: (e) => set(name, e.target.value) });
  const onSubmit = async (event) => {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setFields({});
    try {
      await submit(values);
    } catch (failure) {
      setError(failure.message);
      setFields(failure.fields ?? {});
    } finally {
      setBusy(false);
    }
  };
  return { values, set, bind, onSubmit, error, fields, busy, reset: () => { setValues(initial); setError(''); setFields({}); } };
}
