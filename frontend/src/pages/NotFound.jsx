import { AuthPage } from '../components/layouts.jsx';
import { ButtonLink } from '../components/ui.jsx';

export default function NotFound() {
  return (
    <AuthPage title="Page not found" intro="The address may be mistyped, or the page may have moved.">
      <ButtonLink to="/">Go to the start page</ButtonLink>
    </AuthPage>
  );
}
