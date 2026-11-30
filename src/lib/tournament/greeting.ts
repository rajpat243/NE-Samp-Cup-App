export type NamedPerson = { firstName: string; lastName: string };

/**
 * "Jai Swaminarayan Dhruvbhai" for most members.
 * Sadhus (last name Swami) are addressed as "Jai Swaminarayan Aksharmanan Swami".
 */
export function greeting({ firstName, lastName }: NamedPerson): string {
  const first = firstName.trim();
  if (lastName.trim().toLowerCase() === "swami") {
    return `Jai Swaminarayan ${first} Swami`;
  }
  return `Jai Swaminarayan ${first}bhai`;
}

export function initials({ firstName, lastName }: NamedPerson): string {
  return `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase();
}
