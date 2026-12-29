# @neon1llc/signup-guard

Which email addresses may not sign up for neon1's portals: the owner's blocked addresses and domain entries, public temporary-mail and malicious-domain lists, and review requests.

Public lists: [disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains) (CC0), [disposable](https://github.com/disposable/disposable-email-domains) (MIT), [fakefilter](https://github.com/7c/fakefilter) (BSD-3-Clause), [destroylist](https://github.com/phishdestroy/destroylist) (MIT).

A refresh never takes in a registry suffix (such as `co.uk`, from the [Public Suffix List](https://publicsuffix.org/), MPL-2.0), and holds a list that shrinks or grows by more than 20% in a day. Allowing a review request lets in that one address, not its domain; blocking the address again ends it. Allowed addresses, the history, and review requests expire after a year. The owner's allow entry for a domain, such as a client's, always wins over the public lists.
