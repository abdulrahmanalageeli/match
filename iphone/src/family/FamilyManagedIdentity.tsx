import { UsersRound } from '../BrandIcons';
import { ProtectedProfileName } from '../privacy/DiscoveryPhoto';
import './family-managed-identity.css';

type FamilyManagedIdentityProps = {
  manager?: string;
  variant?: 'inline' | 'row' | 'hero' | 'profile';
  protectedName?: boolean;
};

export function FamilyManagedIdentity({ manager, variant = 'inline', protectedName }: FamilyManagedIdentityProps) {
  const relative = manager?.trim();
  if (!relative) return null;

  return <span className="wd-family-identity" data-variant={variant}>
    <span className="wd-family-identity-label"><UsersRound size={14} aria-hidden="true"/><span><span className="wd-family-label-prefix">حساب </span>عائلي</span></span>
    {variant !== 'inline' && <span className="wd-family-identity-contact"><span className="wd-family-contact-prefix">{variant === 'profile' ? 'التواصل مع' : 'بإدارة'} </span><bdi>{protectedName ? <ProtectedProfileName name={relative}/> : relative}</bdi></span>}
  </span>;
}

/** A quiet line telling the relative, inside the account, whose profile they are acting for. */
export function FamilyAccountNote({ line, className = '' }: { line: string; className?: string }) {
  return <p className={('wd-family-account ' + className).trim()} role="note"><UsersRound size={14} aria-hidden="true"/><span>{line}</span></p>;
}
